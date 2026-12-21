import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { encryptSecret } from '../../common/security/crypto.util';
import { GitHubAccountsService, webhookUrl } from './github-accounts.service';

const ENV_KEYS = ['ENCRYPTION_KEY', 'WEBHOOK_BASE_URL', 'RENDER_EXTERNAL_URL', 'APP_URL'];

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as any;
}

describe('GitHubAccountsService', () => {
  const saved: Record<string, string | undefined> = {};
  let prisma: any;
  let oauth: any;
  let service: GitHubAccountsService;
  let fetchMock: jest.SpyInstance;
  let account: any;

  beforeEach(() => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    for (const k of ENV_KEYS) delete process.env[k];
    process.env.ENCRYPTION_KEY = 'test-encryption-key-that-is-long-enough!!';
    process.env.RENDER_EXTERNAL_URL = 'https://gcb.onrender.com';

    account = { id: 'acc1', userId: 'u1', githubId: '77', login: 'hengloem', encryptedToken: encryptSecret('gho_tok') };
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ githubId: '42' }) },
      gitHubAccount: {
        findUnique: jest.fn().mockResolvedValue(account),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
      repository: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(({ data }) => Promise.resolve({ id: 'repo1', ...data, config: data.config.create })),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    oauth = { revokeToken: jest.fn().mockResolvedValue(undefined) };
    service = new GitHubAccountsService(prisma, oauth);
    fetchMock = jest.spyOn(global, 'fetch' as any);
  });
  afterEach(() => {
    fetchMock.mockRestore();
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it('hides accounts that belong to someone else', async () => {
    prisma.gitHubAccount.findUnique.mockResolvedValue({ ...account, userId: 'other' });
    await expect(service.getOwnAccount('u1', 'acc1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses to unlink the primary account', async () => {
    prisma.user.findUnique.mockResolvedValue({ githubId: '77' });
    await expect(service.unlink('u1', 'acc1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.gitHubAccount.delete).not.toHaveBeenCalled();
  });

  it('unlinks a secondary account and revokes its token', async () => {
    await service.unlink('u1', 'acc1');
    expect(oauth.revokeToken).toHaveBeenCalledWith('gho_tok');
    expect(prisma.gitHubAccount.delete).toHaveBeenCalledWith({ where: { id: 'acc1' } });
  });

  it('asks for repo access when the account has no token', async () => {
    prisma.gitHubAccount.findUnique.mockResolvedValue({ ...account, encryptedToken: null });
    await expect(service.listRepositories('u1', 'acc1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lists repositories and marks those already in GCB', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, [
        { id: 1, full_name: 'hengloem/app', private: true, html_url: 'u', permissions: { admin: true } },
        { id: 2, full_name: 'acme/lib', private: false, html_url: 'u', permissions: { admin: false } },
      ]),
    );
    prisma.repository.findMany.mockResolvedValue([{ id: 'r1', githubRepoId: '1', fullName: 'hengloem/app' }]);

    const repos = await service.listRepositories('u1', 'acc1');
    expect(repos).toEqual([
      expect.objectContaining({ fullName: 'hengloem/app', canConnect: true, registeredRepositoryId: 'r1' }),
      expect.objectContaining({ fullName: 'acme/lib', canConnect: false, registeredRepositoryId: null }),
    ]);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer gho_tok');
  });

  it('connects a repository: creates the webhook and records the manager', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, {
          id: 9,
          full_name: 'hengloem/app',
          name: 'app',
          owner: { login: 'hengloem' },
          default_branch: 'main',
          permissions: { admin: true },
        }),
      )
      .mockResolvedValueOnce(jsonResponse(201, { id: 555 }));

    const repo = await service.connectRepository('u1', 'acc1', 'hengloem/app', { fallbackBaseUrl: 'http://x' });

    const [hookUrl, hookInit] = fetchMock.mock.calls[1];
    expect(hookUrl).toBe('https://api.github.com/repos/hengloem/app/hooks');
    const hookBody = JSON.parse(hookInit.body);
    expect(hookBody.config.url).toBe('https://gcb.onrender.com/api/webhooks/github');
    expect(hookBody.events).toEqual(['push', 'pull_request']);

    const data = prisma.repository.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      fullName: 'hengloem/app',
      githubRepoId: '9',
      githubWebhookId: '555',
      addedById: 'u1',
      githubAccountId: 'acc1',
    });
    expect(data.webhookSecret).not.toContain(hookBody.config.secret);
    expect(repo).not.toHaveProperty('webhookSecret');
  });

  it('refuses repositories the account does not administer', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 9, full_name: 'acme/lib', permissions: { admin: false } }));
    await expect(
      service.connectRepository('u1', 'acc1', 'acme/lib', { fallbackBaseUrl: 'http://x' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses a repository that is already in GCB', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { id: 9, full_name: 'hengloem/app', permissions: { admin: true } }),
    );
    prisma.repository.findFirst.mockResolvedValue({ id: 'r1', addedBy: { githubLogin: 'hengftl' } });
    await expect(
      service.connectRepository('u1', 'acc1', 'hengloem/app', { fallbackBaseUrl: 'http://x' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('takes over an existing GCB webhook when GitHub says it already exists', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { id: 9, full_name: 'hengloem/app', name: 'app', permissions: { admin: true } }),
      )
      .mockResolvedValueOnce(jsonResponse(422, { message: 'Validation Failed', errors: [{ message: 'Hook already exists on this repository' }] }))
      .mockResolvedValueOnce(jsonResponse(200, [{ id: 321, config: { url: 'https://gcb.onrender.com/api/webhooks/github' } }]))
      .mockResolvedValueOnce(jsonResponse(200, { id: 321 }));

    await service.connectRepository('u1', 'acc1', 'hengloem/app', { fallbackBaseUrl: 'http://x' });
    expect(fetchMock.mock.calls[3][1].method).toBe('PATCH');
    expect(prisma.repository.create.mock.calls[0][0].data.githubWebhookId).toBe('321');
  });

  it('builds the webhook URL from WEBHOOK_BASE_URL first', () => {
    process.env.WEBHOOK_BASE_URL = 'https://hooks.example.com/';
    expect(webhookUrl('http://fallback')).toBe('https://hooks.example.com/api/webhooks/github');
    delete process.env.WEBHOOK_BASE_URL;
    delete process.env.RENDER_EXTERNAL_URL;
    expect(webhookUrl('http://fallback')).toBe('http://fallback/api/webhooks/github');
  });
});
