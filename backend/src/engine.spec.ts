import {
  encryptSecret,
  decryptSecret,
  verifyGithubSignature,
  assertEncryptionKeyConfigured,
  safeCompareStrings,
  SecretDecryptionError,
} from '../src/common/security/crypto.util';
import { redactSensitiveData } from '../src/common/security/redact.util';
import {
  DecisionEngineService,
  matchesBranchPattern,
} from '../src/modules/decision/decision-engine.service';
import { ActionDecision, OperatingMode, SuggestionStatus } from '@prisma/client';
import { AIAnalysisOutput } from '../src/modules/ai/interfaces/ai-provider.interface';

describe('Security Utilities', () => {
  it('should encrypt and decrypt secrets cleanly with AES-256-GCM', () => {
    const plainToken = 'pk_12345678_FAKE_TEST_TOKEN_SECRET_123';
    const encrypted = encryptSecret(plainToken);
    expect(encrypted).not.toEqual(plainToken);
    expect(encrypted.split(':').length).toBe(3);

    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toBe(plainToken);
  });

  it('should report a clear error when a secret was encrypted with a different key', () => {
    const encrypted = encryptSecret('pk_123_secret', 'old_key_used_before_the_change');
    expect(() => decryptSecret(encrypted, 'new_production_key_after_change')).toThrow(SecretDecryptionError);
    expect(() => decryptSecret(encrypted, 'new_production_key_after_change')).toThrow(/ENCRYPTION_KEY/);
  });

  it('should redact sensitive API tokens and credentials from code snippets', () => {
    const rawTokens = 'Token: pk_12345678_FAKE0000000000000000000000000000 and sk-abcdef1234567890abcdef1234567890';
    const sanitized = redactSensitiveData(rawTokens);
    expect(sanitized).not.toContain('pk_12345678_FAKE0000000000000000000000000000');
    expect(sanitized).not.toContain('sk-abcdef1234567890abcdef1234567890');
    expect(sanitized).toContain('[REDACTED_CLICKUP_TOKEN]');
    expect(sanitized).toContain('[REDACTED_OPENAI_KEY]');
  });

  it('should verify GitHub HMAC-SHA256 signatures correctly', () => {
    const payload = JSON.stringify({ ref: 'refs/heads/main' });
    const secret = 'webhook_secret_key_123';
    const crypto = require('crypto');
    const hmac = crypto.createHmac('sha256', secret);
    const validSig = 'sha256=' + hmac.update(Buffer.from(payload)).digest('hex');

    expect(verifyGithubSignature(payload, validSig, secret)).toBe(true);
    expect(verifyGithubSignature(payload, 'sha256=invalid', secret)).toBe(false);
  });

  it('should enforce ENCRYPTION_KEY in production mode', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.ENCRYPTION_KEY;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ENCRYPTION_KEY;
      expect(() => assertEncryptionKeyConfigured()).toThrow(/ENCRYPTION_KEY/);

      process.env.ENCRYPTION_KEY = 'a_strong_32_byte_secret_key_for_prod';
      expect(() => assertEncryptionKeyConfigured()).not.toThrow();
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevKey === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = prevKey;
    }
  });

  it('should compare strings safely in constant time', () => {
    expect(safeCompareStrings('secret-token-123', 'secret-token-123')).toBe(true);
    expect(safeCompareStrings('secret-token-123', 'secret-token-124')).toBe(false);
    expect(safeCompareStrings('short', 'much-longer')).toBe(false);
  });
});

describe('Intelligent Decision Engine', () => {
  const engine = new DecisionEngineService();

  const baseAiOutput: AIAnalysisOutput = {
    taskTitle: 'Implement OAuth refresh token rotation',
    taskDescription: 'Adds token revocation endpoints',
    developmentObjective: 'Harden authentication security',
    implementationSummary: 'Added rotation logic to redis session',
    technicalDetails: 'touch AuthController and AuthService',
    affectedModules: ['auth'],
    category: 'Feature',
    suggestedPriority: 'HIGH',
    confidenceScore: 0.92,
    reasoning: 'Independent security feature',
    recommendedAction: 'CREATE_TASK',
  };

  const autoConfig: any = {
    operatingMode: OperatingMode.AUTOMATIC,
    autoApproveMinScore: 0.8,
    branchFilters: ['main'],
    targetListId: 'list-1',
  };

  it('should auto-approve when confidence is high and mode is AUTOMATIC', () => {
    const res = engine.evaluate(baseAiOutput, autoConfig, 'main');
    expect(res.action).toBe(ActionDecision.CREATE_TASK);
    expect(res.status).toBe(SuggestionStatus.APPROVED);
  });

  it('should send to review instead of silently approving when no ClickUp list is configured', () => {
    const res = engine.evaluate(baseAiOutput, { ...autoConfig, targetListId: null }, 'main');
    expect(res.status).toBe(SuggestionStatus.PENDING_REVIEW);
    expect(res.decisionReason).toMatch(/No target ClickUp list/);
  });

  it('should send ADD_ACTIVITY / UPDATE_TASK without a target task to review', () => {
    for (const recommendedAction of ['ADD_ACTIVITY', 'UPDATE_TASK'] as const) {
      const res = engine.evaluate({ ...baseAiOutput, recommendedAction }, autoConfig, 'main');
      expect(res.status).toBe(SuggestionStatus.PENDING_REVIEW);
      expect(res.decisionReason).toMatch(/no matching existing ClickUp task/);
    }
  });

  it('should auto-approve UPDATE_TASK when it has a target task', () => {
    const res = engine.evaluate(
      { ...baseAiOutput, recommendedAction: 'UPDATE_TASK', targetExistingTaskId: 'cu_1' },
      autoConfig,
      'main',
    );
    expect(res.status).toBe(SuggestionStatus.APPROVED);
    expect(res.targetClickUpTaskId).toBe('cu_1');
  });

  it('should send to review queue when mode is REVIEW', () => {
    const config: any = {
      operatingMode: OperatingMode.REVIEW,
      autoApproveMinScore: 0.8,
      branchFilters: ['main'],
    };

    const res = engine.evaluate(baseAiOutput, config, 'main');
    expect(res.status).toBe(SuggestionStatus.PENDING_REVIEW);
  });

  it('should send to review queue when confidence score is below threshold', () => {
    const config: any = {
      operatingMode: OperatingMode.AUTOMATIC,
      autoApproveMinScore: 0.8,
      branchFilters: ['main'],
    };

    const lowConfidenceOutput = { ...baseAiOutput, confidenceScore: 0.65 };
    const res = engine.evaluate(lowConfidenceOutput, config, 'main');
    expect(res.status).toBe(SuggestionStatus.PENDING_REVIEW);
  });

  it('should auto-approve low confidence commits in AUTOMATIC mode when threshold is 0', () => {
    const config: any = {
      operatingMode: OperatingMode.AUTOMATIC,
      autoApproveMinScore: 0,
      branchFilters: ['main'],
      targetListId: 'list-1',
    };

    const lowConfidenceOutput = { ...baseAiOutput, confidenceScore: 0.55 };
    const res = engine.evaluate(lowConfidenceOutput, config, 'main');
    expect(res.status).toBe(SuggestionStatus.APPROVED);
  });

  it('should ignore unmonitored branches based on branchFilters', () => {
    const config: any = {
      operatingMode: OperatingMode.AUTOMATIC,
      autoApproveMinScore: 0.8,
      branchFilters: ['main', 'master'],
    };

    const res = engine.evaluate(baseAiOutput, config, 'feat/experimental');
    expect(res.action).toBe(ActionDecision.IGNORE);
    expect(res.status).toBe(SuggestionStatus.REJECTED);
  });

  it('should match branch filters exactly or by glob without false substring matches', () => {
    expect(matchesBranchPattern('main', 'main')).toBe(true);
    expect(matchesBranchPattern('fix/maintain-deps', 'main')).toBe(false);
    expect(matchesBranchPattern('domain-refactor', 'main')).toBe(false);
    expect(matchesBranchPattern('release/1.2', 'release/*')).toBe(true);
    expect(matchesBranchPattern('release/1.2/hotfix', 'release/*')).toBe(false);
    expect(matchesBranchPattern('feat/auth/oauth', 'feat/**')).toBe(true);
  });
});
