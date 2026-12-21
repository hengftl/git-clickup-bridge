import { Controller, Get, HttpCode, HttpStatus, Logger, Post, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { Public } from '../../common/security/public.decorator';
import { isAuthConfigured } from '../../common/security/api-auth.guard';
import { safeCompareStrings } from '../../common/security/crypto.util';
import {
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  buildCookie,
  clearCookie,
  parseCookies,
  sessionTtlSeconds,
  signSession,
  verifySession,
} from '../../common/security/session.util';
import {
  AccountLinkError,
  GitHubOAuthService,
  REPO_ACCESS_SCOPES,
  SIGN_IN_SCOPES,
} from './github-oauth.service';

type OAuthIntent = 'login' | 'link';

const STATE_TTL_SECONDS = 10 * 60;
const STATE_COOKIE_PATH = '/api/auth';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly github: GitHubOAuthService,
  ) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Which sign-in methods are available (for the dashboard)' })
  config() {
    return {
      authRequired: isAuthConfigured(),
      githubLoginEnabled: this.github.isEnabled(),
    };
  }

  @Public()
  @Get('github')
  @ApiOperation({
    summary:
      'Start "Sign in with GitHub" (intent=register: create an account, choosing the GitHub account first; intent=link: add another GitHub account with repository access to the signed-in user). Browser redirect.',
  })
  startGithubLogin(
    @Req() req: Request,
    @Res() res: Response,
    @Query('intent') intentParam?: string,
    @Query('login') login?: string,
  ) {
    const appUrl = this.github.appUrl(req);
    if (!this.github.isEnabled()) {
      return res.redirect(302, `${appUrl}/?auth_error=github_not_configured`);
    }

    const intent: OAuthIntent = intentParam === 'link' ? 'link' : 'login';
    // Registering is a sign-in for a GitHub account GCB doesn't know yet. GitHub's account
    // picker lets the developer choose which of their GitHub accounts to register with.
    const isRegister = intentParam === 'register';
    if (intent === 'link' && !verifySession(parseCookies(req.headers.cookie)[SESSION_COOKIE])) {
      return res.redirect(302, `${appUrl}/?auth_error=sign_in_first`);
    }

    // Random state, remembered with the intent in a short-lived cookie and checked on the way
    // back (CSRF). The intent is read from the cookie, never from the callback URL.
    const state = crypto.randomBytes(32).toString('hex');
    res.setHeader(
      'Set-Cookie',
      buildCookie(OAUTH_STATE_COOKIE, `${state}.${intent}`, STATE_TTL_SECONDS, STATE_COOKIE_PATH),
    );
    const safeLogin = login && /^[A-Za-z0-9-]{1,39}$/.test(login) ? login : undefined;
    return res.redirect(
      302,
      this.github.authorizeUrl(state, this.github.callbackUrl(appUrl), {
        scope: intent === 'link' ? REPO_ACCESS_SCOPES : SIGN_IN_SCOPES,
        // Without the picker GitHub silently reuses the account signed in on github.com
        selectAccount: (intent === 'link' || isRegister) && !safeLogin,
        login: safeLogin,
      }),
    );
  }

  @Public()
  @Get('github/callback')
  @ApiOperation({ summary: 'GitHub OAuth callback (browser redirect)' })
  async githubCallback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') error?: string,
  ) {
    const appUrl = this.github.appUrl(req);
    const clearState = clearCookie(OAUTH_STATE_COOKIE, STATE_COOKIE_PATH);
    const fail = (reason: string) => {
      res.setHeader('Set-Cookie', clearState);
      return res.redirect(302, `${appUrl}/?auth_error=${encodeURIComponent(reason)}`);
    };

    if (!this.github.isEnabled()) return fail('github_not_configured');
    if (error) return fail(error === 'access_denied' ? 'access_denied' : 'github_error');

    const cookies = parseCookies(req.headers.cookie);
    const [expectedState, storedIntent] = (cookies[OAUTH_STATE_COOKIE] || '').split('.');
    if (!code || !state || !expectedState || !safeCompareStrings(state, expectedState)) {
      this.logger.warn('GitHub sign-in rejected: missing or mismatched OAuth state.');
      return fail('invalid_state');
    }
    const intent: OAuthIntent = storedIntent === 'link' ? 'link' : 'login';
    const ipAddress = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim() || null;

    if (intent === 'link') {
      const userId = verifySession(cookies[SESSION_COOKIE]);
      if (!userId) return fail('sign_in_first');
      try {
        const { accessToken, scopes } = await this.github.exchangeCode(code, this.github.callbackUrl(appUrl));
        const profile = await this.github.fetchProfile(accessToken);
        const { account, created } = await this.github.linkAccount(userId, profile, accessToken, scopes);
        await this.prisma.auditLog.create({
          data: {
            userId,
            action: created ? 'GITHUB_ACCOUNT_LINKED' : 'GITHUB_ACCOUNT_TOKEN_REFRESHED',
            entityType: 'GitHubAccount',
            entityId: account.id,
            details: { githubLogin: account.login, scopes },
            ipAddress,
          },
        });
        res.setHeader('Set-Cookie', clearState);
        return res.redirect(302, `${appUrl}/?linked=${encodeURIComponent(account.login)}`);
      } catch (err: any) {
        if (err instanceof AccountLinkError) return fail(err.code);
        this.logger.error(`Linking a GitHub account failed: ${err.message}`);
        return fail('link_failed');
      }
    }

    try {
      const { accessToken } = await this.github.exchangeCode(code, this.github.callbackUrl(appUrl));
      const profile = await this.github.fetchProfile(accessToken);
      const { user, created } = await this.github.signIn(profile);

      await this.prisma.auditLog.create({
        data: {
          userId: user.id,
          action: created ? 'USER_REGISTERED' : 'USER_LOGIN',
          entityType: 'User',
          entityId: user.id,
          details: { githubLogin: profile.login, role: user.role },
          ipAddress,
        },
      });

      res.setHeader('Set-Cookie', [
        clearState,
        buildCookie(SESSION_COOKIE, signSession(user.id), sessionTtlSeconds()),
      ]);
      // A first sign-in registers the developer; the dashboard greets them
      return res.redirect(302, created ? `${appUrl}/?registered=1` : `${appUrl}/`);
    } catch (err: any) {
      this.logger.error(`GitHub sign-in failed: ${err.message}`);
      return fail('login_failed');
    }
  }

  @Get('me')
  @ApiOperation({ summary: 'The signed-in user (or API token) and their role' })
  me(@Req() req: any) {
    return req.auth;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign out (clears the session cookie)' })
  logout(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Set-Cookie', clearCookie(SESSION_COOKIE));
    return { status: 'signed_out' };
  }
}
