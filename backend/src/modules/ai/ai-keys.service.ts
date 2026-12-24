import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AIKeyProvider, Role, UserAIKey } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { SecretDecryptionError, decryptSecret, encryptSecret } from '../../common/security/crypto.util';
import { AIProviderCredential, IKeyedAIProvider } from './interfaces/ai-provider.interface';
import { ClaudeProvider } from './providers/claude.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { QwenProvider } from './providers/qwen.provider';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-6';
const DEFAULT_QWEN_MODEL = 'qwen3.8-flash';

/** Commits analyzed with the default AI before a user must add a key of their own. */
export const TRIAL_COMMITS = 3;

/** The order a user's keys are tried in. */
const PROVIDER_ORDER: AIKeyProvider[] = [
  AIKeyProvider.GEMINI,
  AIKeyProvider.OPENAI,
  AIKeyProvider.CLAUDE,
  AIKeyProvider.QWEN,
];

/** Who a repository belongs to, which decides whose AI key analyzes its commits. */
export interface RepositoryOwnership {
  addedById: string | null;
  githubWebhookId: string | null;
}

export interface ResolvedAIKey {
  provider: AIKeyProvider;
  credential: AIProviderCredential;
  /** Set for a user's own key, so its last result can be recorded. */
  userKey?: Pick<UserAIKey, 'id' | 'encryptedKey'>;
}

export interface ResolvedAIKeys {
  /**
   * personal: the user's own keys; server: the keys in the environment; trial: the default AI
   * (the server's keys, if any) for the user's first commits only; none: built-in engine.
   */
  source: 'personal' | 'server' | 'trial' | 'none';
  keys: ResolvedAIKey[];
  /** Set when source is trial. */
  trial?: { userId: string; used: number };
}

const PUBLIC_SELECT = {
  provider: true,
  lastFour: true,
  lastUsedAt: true,
  lastError: true,
  lastErrorAt: true,
  updatedAt: true,
};

/** Self-hosters can let every member's repositories use the server's AI keys. */
export function isServerKeyShared(): boolean {
  return process.env.SHARE_SERVER_AI_KEYS?.trim().toLowerCase() === 'true';
}

/** Turns a provider failure into something safe and useful to show the key's owner. */
export function describeKeyFailure(err: any): string {
  if (err instanceof SecretDecryptionError) {
    return "The saved key can't be read any more. Enter it again.";
  }
  const status: number | undefined = err?.status;
  if (status === 401 || status === 403 || (status === 400 && /api[ _]key/i.test(err.message || ''))) {
    return 'The provider rejected this key. Check that it is still active, or enter a new one.';
  }
  if (status === 402 || (status === 400 && /credit balance/i.test(err.message || ''))) {
    return 'The account of this key is out of credit.';
  }
  if (status === 429) return 'The quota or rate limit of this key is used up.';
  if (status) return `The provider returned an error (HTTP ${status}).`;
  return "The provider couldn't be reached or gave an unusable answer.";
}

/**
 * Stores each user's own AI keys and decides which key analyzes a repository's commits.
 * Commits arrive by webhook, when nobody is signed in, so the key belongs to the user who
 * added the repository, not to the commit's author.
 */
@Injectable()
export class AIKeysService {
  private readonly logger = new Logger(AIKeysService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly geminiProvider: GeminiProvider,
    private readonly openAIProvider: OpenAIProvider,
    private readonly claudeProvider: ClaudeProvider,
    private readonly qwenProvider: QwenProvider,
  ) {}

  /** The client that talks to a provider. */
  clientFor(provider: AIKeyProvider): IKeyedAIProvider {
    const clients: Record<AIKeyProvider, IKeyedAIProvider> = {
      GEMINI: this.geminiProvider,
      OPENAI: this.openAIProvider,
      CLAUDE: this.claudeProvider,
      QWEN: this.qwenProvider,
    };
    return clients[provider];
  }

  listForUser(userId: string) {
    return this.prisma.userAIKey.findMany({
      where: { userId },
      select: PUBLIC_SELECT,
      orderBy: { provider: 'asc' },
    });
  }

  async save(userId: string, provider: AIKeyProvider, apiKey: string) {
    const { rejected, baseURL } = await this.clientFor(provider).checkKey(apiKey);
    if (rejected) {
      const hint =
        provider === AIKeyProvider.QWEN ? ' It must be a Model Studio key from the Singapore or Beijing region.' : '';
      throw new BadRequestException(`The provider rejected this API key. Check it and try again.${hint}`);
    }

    const data = {
      encryptedKey: encryptSecret(apiKey),
      baseURL: baseURL ?? null,
      lastFour: apiKey.slice(-4),
      lastUsedAt: null,
      lastError: null,
      lastErrorAt: null,
    };
    const saved = await this.prisma.userAIKey.upsert({
      where: { userId_provider: { userId, provider } },
      create: { userId, provider, ...data },
      update: data,
      select: PUBLIC_SELECT,
    });
    await this.audit(userId, 'AI_KEY_SAVED', provider);
    return saved;
  }

  async remove(userId: string, provider: AIKeyProvider) {
    const { count } = await this.prisma.userAIKey.deleteMany({ where: { userId, provider } });
    if (count === 0) throw new NotFoundException('You have no saved key for this provider.');
    await this.audit(userId, 'AI_KEY_REMOVED', provider);
    return { removed: true };
  }

  /**
   * The keys for a repository's commits. Exactly one source is used: the keys of the user who
   * added it if they saved any, else the server's keys if the repository may use them, else
   * the default AI for the user's trial commits. A failing personal key therefore never falls through to the server's keys.
   */
  async resolveForRepository(repo: RepositoryOwnership): Promise<ResolvedAIKeys> {
    if (repo.addedById) return this.resolveForUser(repo.addedById);

    // No known owner: an admin registered it by name (e.g. with the API token). One with a
    // GCB-created webhook was added by a user whose account is gone, so it isn't the server's.
    return this.serverKeysIf(!repo.githubWebhookId || isServerKeyShared());
  }

  /** The keys that repositories added by this user are analyzed with. */
  async resolveForUser(userId: string): Promise<ResolvedAIKeys> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, aiKeys: true, trialCommitsUsed: true },
    });
    if (!user) return { source: 'none', keys: [] };
    if (user.aiKeys.length > 0) {
      const keys = await this.decryptAll(user.aiKeys);
      return { source: keys.length > 0 ? 'personal' : 'none', keys };
    }
    if (user.role === Role.ADMIN || isServerKeyShared()) return this.serverKeys();
    return {
      source: 'trial',
      keys: this.serverKeys().keys,
      trial: { userId, used: user.trialCommitsUsed },
    };
  }

  /**
   * Uses up one of the user's trial commits; false if none are left. Counted on the user, in one
   * statement, so parallel pushes or re-adding a repository can't stretch the trial.
   */
  async takeTrialCommit(userId: string): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, trialCommitsUsed: { lt: TRIAL_COMMITS } },
      data: { trialCommitsUsed: { increment: 1 } },
    });
    return count > 0;
  }

  /** Commits in the user's repositories that wait until the user adds a key. */
  countWaitingCommits(userId: string): Promise<number> {
    return this.prisma.commit.count({
      where: {
        awaitingKeyBranch: { not: null },
        suggestions: { none: {} },
        repository: { addedById: userId, isActive: true },
      },
    });
  }

  /** The server's own keys, for requests that act as the admin (API token, or no sign-in set up). */
  serverKeys(): ResolvedAIKeys {
    return this.serverKeysIf(true);
  }

  /** Remember how the last analysis with a user's key went, so Settings can show it. */
  async recordResult(key: ResolvedAIKey['userKey'], error?: unknown): Promise<void> {
    if (!key) return;
    const now = new Date();
    try {
      await this.prisma.userAIKey.updateMany({
        // Skip if the user replaced the key while this analysis was running
        where: { id: key.id, encryptedKey: key.encryptedKey },
        data: error
          ? { lastError: describeKeyFailure(error), lastErrorAt: now }
          : { lastUsedAt: now, lastError: null, lastErrorAt: null },
      });
    } catch (err: any) {
      this.logger.warn(`Could not record the last result of an AI key: ${err.message}`);
    }
  }

  private async decryptAll(rows: UserAIKey[]): Promise<ResolvedAIKey[]> {
    const keys: ResolvedAIKey[] = [];
    for (const provider of PROVIDER_ORDER) {
      const row = rows.find((r) => r.provider === provider);
      if (!row) continue;
      const userKey = { id: row.id, encryptedKey: row.encryptedKey };
      try {
        const apiKey = decryptSecret(row.encryptedKey);
        const credential: AIProviderCredential = { apiKey, model: this.personalModel(provider) };
        if (row.baseURL) credential.baseURL = row.baseURL;
        keys.push({ provider, credential, userKey });
      } catch (err: any) {
        this.logger.warn(`Skipping an unreadable ${provider} key of user ${row.userId}: ${err.message}`);
        await this.recordResult(userKey, err);
      }
    }
    return keys;
  }

  /**
   * Personal keys only ever go to the provider's official API: their baseURL is unset, or the
   * official region found when a Qwen key was saved.
   * OPENAI_BASE_URL may point the server's key at another company's endpoint; OPENAI_MODEL
   * then names a model OpenAI doesn't have, so it is ignored for personal keys.
   */
  private personalModel(provider: AIKeyProvider): string {
    if (provider === AIKeyProvider.GEMINI) return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    if (provider === AIKeyProvider.CLAUDE) return process.env.CLAUDE_MODEL?.trim() || DEFAULT_CLAUDE_MODEL;
    if (provider === AIKeyProvider.QWEN) return process.env.QWEN_MODEL?.trim() || DEFAULT_QWEN_MODEL;
    const baseURL = process.env.OPENAI_BASE_URL?.trim();
    const serverUsesOpenAI = !baseURL || /^https:\/\/api\.openai\.com(\/|$)/i.test(baseURL);
    return (serverUsesOpenAI && process.env.OPENAI_MODEL?.trim()) || DEFAULT_OPENAI_MODEL;
  }

  private serverKeysIf(allowed: boolean): ResolvedAIKeys {
    const keys: ResolvedAIKey[] = [];
    const gemini = process.env.GEMINI_API_KEY?.trim();
    const openai = process.env.OPENAI_API_KEY?.trim();
    if (allowed && gemini) {
      keys.push({
        provider: AIKeyProvider.GEMINI,
        credential: { apiKey: gemini, model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL },
      });
    }
    if (allowed && openai) {
      keys.push({
        provider: AIKeyProvider.OPENAI,
        credential: {
          apiKey: openai,
          model: process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
          baseURL: process.env.OPENAI_BASE_URL?.trim() || undefined,
        },
      });
    }
    return { source: keys.length > 0 ? 'server' : 'none', keys };
  }

  private audit(userId: string, action: string, provider: AIKeyProvider) {
    return this.prisma.auditLog.create({
      data: { userId, action, entityType: 'UserAIKey', details: { provider } },
    });
  }
}
