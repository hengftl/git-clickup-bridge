import { AuthController } from './auth.controller';
import { GitHubOAuthService } from './github-oauth.service';

describe('AuthController GitHub start', () => {
  const saved = {
    id: process.env.GITHUB_OAUTH_CLIENT_ID,
    secret: process.env.GITHUB_OAUTH_CLIENT_SECRET,
    app: process.env.APP_URL,
  };
  let controller: AuthController;

  beforeEach(() => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'cid';
    process.env.GITHUB_OAUTH_CLIENT_SECRET = 'secret';
    process.env.APP_URL = 'https://gcb.example.com';
    controller = new AuthController({} as any, new GitHubOAuthService({} as any));
  });
  afterEach(() => {
    for (const [key, value] of [
      ['GITHUB_OAUTH_CLIENT_ID', saved.id],
      ['GITHUB_OAUTH_CLIENT_SECRET', saved.secret],
      ['APP_URL', saved.app],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const start = (intent?: string) => {
    const res: any = { setHeader: jest.fn(), redirect: jest.fn() };
    controller.startGithubLogin({ headers: {} } as any, res, intent);
    return { location: new URL(res.redirect.mock.calls[0][1]), cookie: String(res.setHeader.mock.calls[0]?.[1] || '') };
  };

  it('signs in with identity scopes and no account picker', () => {
    const { location } = start();
    expect(location.origin + location.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(location.searchParams.get('scope')).toBe('read:user user:email');
    expect(location.searchParams.get('prompt')).toBeNull();
    expect(location.searchParams.get('redirect_uri')).toBe('https://gcb.example.com/api/auth/github/callback');
  });

  it('registers with the account picker, identity scopes only, as a normal sign-in', () => {
    const { location, cookie } = start('register');
    expect(location.searchParams.get('prompt')).toBe('select_account');
    expect(location.searchParams.get('scope')).toBe('read:user user:email');
    expect(cookie).toMatch(/gcb_oauth_state=[0-9a-f]+\.login;/);
  });

  it('refuses to link an account without a session', () => {
    const res: any = { setHeader: jest.fn(), redirect: jest.fn() };
    controller.startGithubLogin({ headers: {} } as any, res, 'link');
    expect(res.redirect).toHaveBeenCalledWith(302, 'https://gcb.example.com/?auth_error=sign_in_first');
  });
});
