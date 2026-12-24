import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AIKeyProvider, Role } from '@prisma/client';
import { AIKeysService, describeKeyFailure } from './ai-keys.service';
import { AIProviderError } from './interfaces/ai-provider.interface';
import { SecretDecryptionError, decryptSecret, encryptSecret } from '../../common/security/crypto.util';

const USER_KEY = 'user-gemini-key-000000001234';

describe('AIKeysService', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env.ENCRYPTION_KEY = 'test-encryption-key-0123456789';
    process.env.GEMINI_API_KEY = 'server-gemini';
    process.env.OPENAI_API_KEY = 'server-openai';
    delete process.env.GEMINI_MODEL;
    delete process.env.OPENAI_MODEL;
    delete process.env.OPENAI_BASE_URL;
    delete process.env.SHARE_SERVER_AI_KEYS;
  });
  afterEach(() => {
    process.env = { ...origEnv };
  });

  const row = (provider: AIKeyProvider, apiKey = USER_KEY) => ({
    id: `key-${provider}`,
    userId: 'u1',
    provider,
    encryptedKey: encryptSecret(apiKey),
  });

  const setup = (user: any = null) => {
    const prisma: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue(user),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      userAIKey: {
        upsert: jest.fn().mockResolvedValue({ provider: 'GEMINI', lastFour: '1234' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const client = (): any => ({ checkKey: jest.fn().mockResolvedValue({ rejected: false }) });
    const [gemini, openai, claude, qwen] = [client(), client(), client(), client()];
    return { prisma, gemini, qwen, service: new AIKeysService(prisma, gemini, openai, claude, qwen) };
  };

  const addedBy = (id: string | null, githubWebhookId: string | null = '99') => ({ addedById: id, githubWebhookId });

  describe('whose key analyzes a repository', () => {
    it("uses only the adder's own keys, in a fixed order", async () => {
      const { service } = setup({
        role: Role.DEVELOPER,
        aiKeys: [
          { ...row(AIKeyProvider.QWEN, 'user-qwen'), baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
          row(AIKeyProvider.CLAUDE, 'user-claude'),
          row(AIKeyProvider.OPENAI, 'user-openai'),
          row(AIKeyProvider.GEMINI),
        ],
      });
      const { source, keys } = await service.resolveForRepository(addedBy('u1'));

      expect(source).toBe('personal');
      expect(keys.map((k) => k.credential.apiKey)).toEqual([USER_KEY, 'user-openai', 'user-claude', 'user-qwen']);
      expect(keys[3].credential.baseURL).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1');
    });

    it("gives a developer without a key the server's key only as a trial", async () => {
      const { service } = setup({ role: Role.DEVELOPER, aiKeys: [], trialCommitsUsed: 1 });
      const { source, keys, trial } = await service.resolveForRepository(addedBy('u1'));
      expect(source).toBe('trial');
      expect(trial).toEqual({ userId: 'u1', used: 1 });
      expect(keys[0].credential.apiKey).toBe('server-gemini');
    });

    it('counts trial commits in one conditional update, so parallel pushes stay within the limit', async () => {
      const { service, prisma } = setup();
      expect(await service.takeTrialCommit('u1')).toBe(true);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u1', trialCommitsUsed: { lt: 3 } },
        data: { trialCommitsUsed: { increment: 1 } },
      });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      expect(await service.takeTrialCommit('u1')).toBe(false);
    });

    it("uses the server's keys for an admin without a key", async () => {
      const { service } = setup({ role: Role.ADMIN, aiKeys: [] });
      const { source, keys } = await service.resolveForRepository(addedBy('u1'));
      expect(source).toBe('server');
      expect(keys.map((k) => k.credential.apiKey)).toEqual(['server-gemini', 'server-openai']);
    });

    it("shares the server's keys with everyone when SHARE_SERVER_AI_KEYS=true", async () => {
      process.env.SHARE_SERVER_AI_KEYS = 'true';
      const { service } = setup({ role: Role.DEVELOPER, aiKeys: [] });
      expect((await service.resolveForRepository(addedBy('u1'))).source).toBe('server');
    });

    it('treats a repository without an owner as admin-added only if GCB did not create its webhook', async () => {
      const { service } = setup();
      expect((await service.resolveForRepository(addedBy(null, null))).source).toBe('server');
      expect((await service.resolveForRepository(addedBy(null, '99'))).source).toBe('none');
    });

    it("skips an unreadable key without falling back to the server's, even for an admin", async () => {
      const broken = { ...row(AIKeyProvider.GEMINI), encryptedKey: encryptSecret(USER_KEY, 'another-key') };
      const { service, prisma } = setup({ role: Role.ADMIN, aiKeys: [broken] });

      expect(await service.resolveForRepository(addedBy('u1'))).toEqual({ source: 'none', keys: [] });
      expect(prisma.userAIKey.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ lastError: expect.stringContaining('Enter it again') }) }),
      );
    });

    it("never sends a user's key to the server's custom endpoint or model", async () => {
      process.env.OPENAI_BASE_URL = 'https://api.groq.com/openai/v1';
      process.env.OPENAI_MODEL = 'llama-3';
      const { service } = setup({ role: Role.DEVELOPER, aiKeys: [row(AIKeyProvider.OPENAI)] });
      const { keys } = await service.resolveForUser('u1');

      expect(keys[0].credential).toEqual({ apiKey: USER_KEY, model: 'gpt-4o-mini' });
      expect(service.serverKeys().keys[1].credential).toEqual({
        apiKey: 'server-openai',
        model: 'llama-3',
        baseURL: 'https://api.groq.com/openai/v1',
      });
    });
  });

  describe('saving and removing', () => {
    it('stores the key encrypted and never returns or audits it', async () => {
      const { service, prisma } = setup();
      const result = await service.save('u1', AIKeyProvider.GEMINI, USER_KEY);

      const args = prisma.userAIKey.upsert.mock.calls[0][0];
      expect(args.create.encryptedKey).not.toContain(USER_KEY);
      expect(decryptSecret(args.create.encryptedKey)).toBe(USER_KEY);
      expect(args.create.lastFour).toBe('1234');
      expect(args.select).not.toHaveProperty('encryptedKey');
      expect(JSON.stringify([result, prisma.auditLog.create.mock.calls])).not.toContain(USER_KEY);
    });

    it('refuses a key the provider rejects', async () => {
      const { service, prisma, gemini } = setup();
      gemini.checkKey.mockResolvedValue({ rejected: true });
      await expect(service.save('u1', AIKeyProvider.GEMINI, USER_KEY)).rejects.toThrow(BadRequestException);
      expect(prisma.userAIKey.upsert).not.toHaveBeenCalled();
    });

    it('remembers the region of a Qwen key', async () => {
      const { service, prisma, qwen } = setup();
      qwen.checkKey.mockResolvedValue({ rejected: false, baseURL: 'https://region' });
      await service.save('u1', AIKeyProvider.QWEN, USER_KEY);
      expect(prisma.userAIKey.upsert.mock.calls[0][0].update.baseURL).toBe('https://region');
    });

    it("removes only the user's own key", async () => {
      const { service, prisma } = setup();
      await service.remove('u1', AIKeyProvider.OPENAI);
      expect(prisma.userAIKey.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1', provider: 'OPENAI' } });

      prisma.userAIKey.deleteMany.mockResolvedValue({ count: 0 });
      await expect(service.remove('u1', AIKeyProvider.OPENAI)).rejects.toThrow(NotFoundException);
    });
  });

  it('explains failures without repeating what the provider said', () => {
    expect(describeKeyFailure(new AIProviderError('key sk-abc is bad', 401))).toMatch(/rejected this key/);
    expect(describeKeyFailure(new AIProviderError('API key not valid', 400))).toMatch(/rejected this key/);
    expect(describeKeyFailure(new AIProviderError('Bad schema', 400))).toBe('The provider returned an error (HTTP 400).');
    expect(describeKeyFailure(new AIProviderError('Your credit balance is too low', 400))).toMatch(/out of credit/);
    expect(describeKeyFailure(new AIProviderError('slow down', 429))).toMatch(/quota/);
    expect(describeKeyFailure(new SecretDecryptionError())).toMatch(/Enter it again/);
    expect(describeKeyFailure(new Error('socket sk-abc'))).not.toContain('sk-abc');
  });
});
