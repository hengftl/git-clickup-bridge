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
} from '../../common/security/session.util';
import { GitHubOAuthService } from './github-oauth.service';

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
  @ApiOperation({ summary: 'Start "Sign in with GitHub" (browser redirect)' })
  startGithubLogin(@Req() req: Request, @Res() res: Response) {
    const appUrl = this.github.appUrl(req);
    if (!this.github.isEnabled()) {
      return res.redirect(302, `${appUrl}/?auth_error=github_not_configured`);
    }

    // Random state, remembered in a short-lived cookie and checked on the way back (CSRF)
    const state = crypto.randomBytes(32).toString('hex');
    res.setHeader('Set-Cookie', buildCookie(OAUTH_STATE_COOKIE, state, STATE_TTL_SECONDS, STATE_COOKIE_PATH));
    return res.redirect(302, this.github.authorizeUrl(state, this.github.callbackUrl(appUrl)));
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

    const expectedState = parseCookies(req.headers.cookie)[OAUTH_STATE_COOKIE];
    if (!code || !state || !expectedState || !safeCompareStrings(state, expectedState)) {
      this.logger.warn('GitHub sign-in rejected: missing or mismatched OAuth state.');
      return fail('invalid_state');
    }

    try {
      const accessToken = await this.github.exchangeCode(code, this.github.callbackUrl(appUrl));
      const profile = await this.github.fetchProfile(accessToken);
      const { user, created } = await this.github.upsertUser(profile);

      await this.prisma.auditLog.create({
        data: {
          userId: user.id,
          action: created ? 'USER_REGISTERED' : 'USER_LOGIN',
          entityType: 'User',
          entityId: user.id,
          details: { githubLogin: user.githubLogin, role: user.role },
          ipAddress: String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim() || null,
        },
      });

      res.setHeader('Set-Cookie', [
        clearState,
        buildCookie(SESSION_COOKIE, signSession(user.id), sessionTtlSeconds()),
      ]);
      return res.redirect(302, `${appUrl}/`);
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
