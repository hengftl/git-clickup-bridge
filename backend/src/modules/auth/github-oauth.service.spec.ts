import { Role } from '@prisma/client';
import { GitHubOAuthService } from './github-oauth.service';

const profile = { id: '42', login: 'Octo', name: 'Octo Cat', email: 'o@example.com', avatarUrl: null };

describe('GitHubOAuthService.upsertUser', () => {
  const savedAdmins = process.env.ADMIN_GITHUB_LOGINS;
  let prisma: any;
  let service: GitHubOAuthService;

  beforeEach(() => {
    delete process.env.ADMIN_GITHUB_LOGINS;
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) => Promise.resolve({ id: 'new', ...data })),
        update: jest.fn(({ data }) => Promise.resolve({ id: 'existing', ...data })),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    service = new GitHubOAuthService(prisma);
  });
  afterEach(() => {
    if (savedAdmins === undefined) delete process.env.ADMIN_GITHUB_LOGINS;
    else process.env.ADMIN_GITHUB_LOGINS = savedAdmins;
  });

  it('registers a new GitHub user as a developer', async () => {
    const { user, created } = await service.upsertUser(profile);
    expect(created).toBe(true);
    expect(user.role).toBe(Role.DEVELOPER);
    expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({ githubId: '42', githubLogin: 'Octo' });
  });

  it('makes logins in ADMIN_GITHUB_LOGINS admins (case-insensitive)', async () => {
    process.env.ADMIN_GITHUB_LOGINS = 'someone, octo';
    const { user } = await service.upsertUser(profile);
    expect(user.role).toBe(Role.ADMIN);
  });

  it('keeps an existing user role that an admin changed', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing', role: Role.VIEWER });
    await service.upsertUser(profile);
    expect(prisma.user.update.mock.calls[0][0].data.role).toBeUndefined();
  });

  it('promotes an existing user who is listed as admin', async () => {
    process.env.ADMIN_GITHUB_LOGINS = 'octo';
    prisma.user.findUnique.mockResolvedValue({ id: 'existing', role: Role.DEVELOPER });
    await service.upsertUser(profile);
    expect(prisma.user.update.mock.calls[0][0].data.role).toBe(Role.ADMIN);
  });

  it('frees a login that moved to a different GitHub account', async () => {
    await service.upsertUser(profile);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { githubLogin: 'Octo', NOT: { githubId: '42' } },
      data: { githubLogin: null },
    });
  });
});
