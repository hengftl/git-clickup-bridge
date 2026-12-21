import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { IS_PUBLIC_KEY } from './public.decorator';
import { safeCompareStrings } from './crypto.util';
import { AuthPrincipal, MIN_ROLE_KEY, defaultMinRole, hasRole } from './roles';
import { SESSION_COOKIE, parseCookies, verifySession } from './session.util';

/** Auth is on once an admin API token or GitHub sign-in is configured. */
export function isAuthConfigured(): boolean {
  return Boolean(process.env.API_AUTH_TOKEN?.trim() || process.env.GITHUB_OAUTH_CLIENT_ID?.trim());
}

/**
 * Authenticates every non-public request and enforces roles.
 *
 * Accepted credentials:
 *  - `Authorization: Bearer <API_AUTH_TOKEN>` or `X-API-Key` — scripts and the admin; acts as ADMIN.
 *  - the `gcb_session` cookie set by GitHub sign-in — the user's current role from the database,
 *    so a role change applies on their next request.
 *
 * The signed-in principal is attached to the request as `request.auth`.
 */
@Injectable()
export class ApiAuthGuard implements CanActivate {
  private readonly logger = new Logger(ApiAuthGuard.name);
  private warnedUnprotected = false;

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    let principal = await this.resolvePrincipal(request);

    if (!principal) {
      if (isAuthConfigured()) {
        throw new UnauthorizedException('Sign in with GitHub or provide a valid API token.');
      }
      if (!this.warnedUnprotected) {
        this.warnedUnprotected = true;
        this.logger.warn(
          'Neither API_AUTH_TOKEN nor GitHub sign-in (GITHUB_OAUTH_CLIENT_ID) is configured. The management API is open to anyone. Configure one in production.',
        );
      }
      principal = { kind: 'anonymous', role: Role.ADMIN };
    }

    request.auth = principal;

    const required =
      this.reflector.getAllAndOverride<Role>(MIN_ROLE_KEY, targets) ?? defaultMinRole(request.method);
    if (!hasRole(principal.role, required)) {
      throw new ForbiddenException(
        `This action needs the ${required} role; you are ${principal.role}. Ask an admin to change your role.`,
      );
    }
    return true;
  }

  private async resolvePrincipal(request: any): Promise<AuthPrincipal | null> {
    // 1. Admin API token. A wrong token is ignored rather than rejected, so a stale token
    // saved in the browser doesn't lock out a user who is signed in with GitHub.
    const expectedToken = process.env.API_AUTH_TOKEN?.trim();
    if (expectedToken) {
      const authHeader: string | undefined = request.headers?.authorization;
      const apiKeyHeader: unknown = request.headers?.['x-api-key'];
      const provided = authHeader?.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : typeof apiKeyHeader === 'string'
          ? apiKeyHeader.trim()
          : '';
      if (provided && safeCompareStrings(provided, expectedToken)) {
        return { kind: 'api-token', role: Role.ADMIN };
      }
    }

    // 2. GitHub sign-in session
    const userId = verifySession(parseCookies(request.headers?.cookie)[SESSION_COOKIE]);
    if (!userId) return null;

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return null;

    return {
      kind: 'user',
      role: user.role,
      userId: user.id,
      githubLogin: user.githubLogin ?? undefined,
      name: user.name,
      avatarUrl: user.avatarUrl,
    };
  }
}
