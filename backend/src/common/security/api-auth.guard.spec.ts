import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ApiAuthGuard } from './api-auth.guard';
import { IS_PUBLIC_KEY } from './public.decorator';
import { MIN_ROLE_KEY } from './roles';
import { SESSION_COOKIE, signSession, verifySession, parseCookies } from './session.util';

const ENV_KEYS = ['API_AUTH_TOKEN', 'GITHUB_OAUTH_CLIENT_ID', 'JWT_SECRET', 'ENCRYPTION_KEY', 'NODE_ENV'];

function makeContext(request: any, meta: Record<string, any> = {}) {
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => meta[key]),
  } as unknown as Reflector;
  const context: any = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return { reflector, context };
}

describe('ApiAuthGuard', () => {
  const saved: Record<string, string | undefined> = {};
  let prisma: any;

  beforeEach(() => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    for (const k of ENV_KEYS) delete process.env[k];
    process.env.JWT_SECRET = 'test-secret';
    prisma = { user: { findUnique: jest.fn() } };
  });
  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  const run = (request: any, meta?: Record<string, any>) => {
    const req = { method: 'GET', headers: {}, ...request };
    const { reflector, context } = makeContext(req, meta);
    return new ApiAuthGuard(reflector, prisma).canActivate(context);
  };

  it('lets public routes through without credentials', async () => {
    process.env.API_AUTH_TOKEN = 'admin-token';
    await expect(run({}, { [IS_PUBLIC_KEY]: true })).resolves.toBe(true);
  });

  it('stays open (as admin) when no auth is configured', async () => {
    const request: any = { method: 'POST', headers: {} };
    const { reflector, context } = makeContext(request);
    await expect(new ApiAuthGuard(reflector, prisma).canActivate(context)).resolves.toBe(true);
    expect(request.auth).toMatchObject({ kind: 'anonymous', role: Role.ADMIN });
  });

  it('rejects anonymous requests once GitHub sign-in is configured', async () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'client';
    await expect(run({})).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepts the API token as admin', async () => {
    process.env.API_AUTH_TOKEN = 'admin-token';
    const request: any = { method: 'DELETE', headers: { authorization: 'Bearer admin-token' } };
    const { reflector, context } = makeContext(request);
    await expect(new ApiAuthGuard(reflector, prisma).canActivate(context)).resolves.toBe(true);
    expect(request.auth).toMatchObject({ kind: 'api-token', role: Role.ADMIN });
  });

  it('falls back to the session when a stale API token is sent', async () => {
    process.env.API_AUTH_TOKEN = 'admin-token';
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: Role.DEVELOPER, githubLogin: 'dev' });
    const request: any = {
      method: 'GET',
      headers: { authorization: 'Bearer old-token', cookie: `${SESSION_COOKIE}=${signSession('u1')}` },
    };
    const { reflector, context } = makeContext(request);
    await expect(new ApiAuthGuard(reflector, prisma).canActivate(context)).resolves.toBe(true);
    expect(request.auth).toMatchObject({ kind: 'user', userId: 'u1', role: Role.DEVELOPER });
  });

  it('lets a developer read but not change settings by default', async () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'client';
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: Role.DEVELOPER, githubLogin: 'dev' });
    const cookie = `${SESSION_COOKIE}=${signSession('u1')}`;

    await expect(run({ method: 'GET', headers: { cookie } })).resolves.toBe(true);
    await expect(run({ method: 'PATCH', headers: { cookie } })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lets a developer use routes opened to developers', async () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'client';
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: Role.DEVELOPER, githubLogin: 'dev' });
    const cookie = `${SESSION_COOKIE}=${signSession('u1')}`;
    await expect(
      run({ method: 'POST', headers: { cookie } }, { [MIN_ROLE_KEY]: Role.DEVELOPER }),
    ).resolves.toBe(true);
  });

  it('blocks a viewer from reviewing', async () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'client';
    prisma.user.findUnique.mockResolvedValue({ id: 'u2', role: Role.VIEWER, githubLogin: 'viewer' });
    const cookie = `${SESSION_COOKIE}=${signSession('u2')}`;
    await expect(
      run({ method: 'POST', headers: { cookie } }, { [MIN_ROLE_KEY]: Role.DEVELOPER }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a session for a user that no longer exists', async () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'client';
    prisma.user.findUnique.mockResolvedValue(null);
    const cookie = `${SESSION_COOKIE}=${signSession('gone')}`;
    await expect(run({ headers: { cookie } })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('session tokens', () => {
  const saved = process.env.JWT_SECRET;
  afterEach(() => {
    if (saved === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = saved;
  });

  it('round-trips a user ID', () => {
    process.env.JWT_SECRET = 'one';
    expect(verifySession(signSession('user-1'))).toBe('user-1');
  });

  it('rejects tokens signed with another secret, and garbage', () => {
    process.env.JWT_SECRET = 'one';
    const token = signSession('user-1');
    process.env.JWT_SECRET = 'two';
    expect(verifySession(token)).toBeNull();
    expect(verifySession('not-a-jwt')).toBeNull();
    expect(verifySession(undefined)).toBeNull();
  });

  it('parses cookie headers', () => {
    expect(parseCookies('a=1; gcb_session=x%3Dy;  b = 2')).toEqual({ a: '1', gcb_session: 'x=y', b: '2' });
    expect(parseCookies(undefined)).toEqual({});
  });
});
