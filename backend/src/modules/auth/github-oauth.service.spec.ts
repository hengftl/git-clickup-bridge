import { Role } from '@prisma/client';
import { AccountLinkError, GitHubOAuthService } from './github-oauth.service';

const profile = { id: '42', login: 'Octo', name: 'Octo Cat', email: 'o@example.com', avatarUrl: null };
const second = { id: '77', login: 'octo-work', name: null, email: null, avatarUrl: null };

describe('GitHubOAuthService', () => {
  const savedEnv = { admins: process.env.ADMIN_GITHUB_LOGINS, key: process.env.ENCRYPTION_KEY };
  let prisma: any;
  let service: GitHubOAuthService;

  beforeEach(() => {
    delete process.env.ADMIN_GITHUB_LOGINS;
    process.env.ENCRYPTION_KEY = 'test-encryption-key-that-is-long-enough!!';
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) => Promise.resolve({ id: 'new', ...data })),
        update: jest.fn(({ data }) => Promise.resolve({ id: 'existing', ...data })),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      gitHubAccount: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn(({ create }) => Promise.resolve({ id: 'acc', ...create })),
      },
    };
    service = new GitHubOAuthService(prisma);
  });
  afterEach(() => {
    if (savedEnv.admins === undefined) delete process.env.ADMIN_GITHUB_LOGINS;
    else process.env.ADMIN_GITHUB_LOGINS = savedEnv.admins;
    if (savedEnv.key === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = savedEnv.key;
  });

  describe('signIn', () => {
    it('registers a new GitHub user as a developer, with the account linked', async () => {
      const { user, created } = await service.signIn(profile);
      expect(created).toBe(true);
      expect(user.role).toBe(Role.DEVELOPER);
      expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({ githubId: '42', githubLogin: 'Octo' });
      expect(prisma.gitHubAccount.upsert.mock.calls[0][0].create).toMatchObject({ userId: 'new', githubId: '42' });
    });

    it('makes logins in ADMIN_GITHUB_LOGINS admins (case-insensitive)', async () => {
      process.env.ADMIN_GITHUB_LOGINS = 'someone, octo';
      const { user } = await service.signIn(profile);
      expect(user.role).toBe(Role.ADMIN);
    });

    it('signs in with a secondary linked account without changing the display identity', async () => {
      prisma.gitHubAccount.findUnique.mockResolvedValue({ userId: 'u1', githubId: '77' });
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', githubId: '42', role: Role.DEVELOPER });
      const { created } = await service.signIn(second);
      expect(created).toBe(false);
      const call = prisma.user.update.mock.calls[0][0];
      expect(call.where).toEqual({ id: 'u1' });
      expect(call.data.githubLogin).toBeUndefined();
      expect(call.data.lastLoginAt).toBeInstanceOf(Date);
    });

    it('never stores a token on plain sign-in (keeps one already stored)', async () => {
      prisma.gitHubAccount.findUnique.mockResolvedValue({ userId: 'u1', githubId: '42' });
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', githubId: '42', role: Role.DEVELOPER });
      await service.signIn(profile);
      const call = prisma.gitHubAccount.upsert.mock.calls[0][0];
      expect(call.update.encryptedToken).toBeUndefined();
      expect(call.create.encryptedToken).toBeUndefined();
    });

    it('keeps an existing role that an admin changed', async () => {
      prisma.gitHubAccount.findUnique.mockResolvedValue({ userId: 'u1', githubId: '42' });
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', githubId: '42', role: Role.VIEWER });
      await service.signIn(profile);
      expect(prisma.user.update.mock.calls[0][0].data.role).toBeUndefined();
    });

    it('promotes an existing user who is listed as admin', async () => {
      process.env.ADMIN_GITHUB_LOGINS = 'octo';
      prisma.gitHubAccount.findUnique.mockResolvedValue({ userId: 'u1', githubId: '42' });
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', githubId: '42', role: Role.DEVELOPER });
      await service.signIn(profile);
      expect(prisma.user.update.mock.calls[0][0].data.role).toBe(Role.ADMIN);
    });

    it('adopts users registered before linked accounts existed', async () => {
      prisma.user.findUnique.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where.githubId === '42' || where.id === 'legacy'
            ? { id: 'legacy', githubId: '42', role: Role.ADMIN }
            : null,
        ),
      );
      const { created } = await service.signIn(profile);
      expect(created).toBe(false);
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.gitHubAccount.upsert.mock.calls[0][0].create).toMatchObject({ userId: 'legacy' });
    });
  });

  describe('linkAccount', () => {
    it('links a new account to the user with an encrypted token', async () => {
      const { created } = await service.linkAccount('u1', second, 'gho_secret', 'repo,admin:repo_hook');
      expect(created).toBe(true);
      const create = prisma.gitHubAccount.upsert.mock.calls[0][0].create;
      expect(create).toMatchObject({
        userId: 'u1',
        githubId: '77',
        login: 'octo-work',
        tokenScopes: 'repo,admin:repo_hook',
      });
      expect(create.encryptedToken).toBeTruthy();
      expect(create.encryptedToken).not.toContain('gho_secret');
    });

    it('refuses an account that belongs to another GCB user', async () => {
      prisma.gitHubAccount.findUnique.mockResolvedValue({ userId: 'someone-else', githubId: '77' });
      await expect(service.linkAccount('u1', second, 'tok', 'repo')).rejects.toBeInstanceOf(AccountLinkError);
      expect(prisma.gitHubAccount.upsert).not.toHaveBeenCalled();
    });

    it('refreshes the token of an account the user already has', async () => {
      prisma.gitHubAccount.findUnique.mockResolvedValue({ userId: 'u1', githubId: '77' });
      const { created } = await service.linkAccount('u1', second, 'tok2', 'repo');
      expect(created).toBe(false);
      expect(prisma.gitHubAccount.upsert.mock.calls[0][0].update.encryptedToken).toBeTruthy();
    });
  });

  it('asks GitHub for the account picker when linking', () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'cid';
    const url = new URL(service.authorizeUrl('st', 'https://app/cb', { scope: 'repo', selectAccount: true }));
    expect(url.searchParams.get('prompt')).toBe('select_account');
    expect(url.searchParams.get('scope')).toBe('repo');
    delete process.env.GITHUB_OAUTH_CLIENT_ID;
  });
});
