import { encryptSecret, decryptSecret, verifyGithubSignature } from '../src/common/security/crypto.util';
import { redactSensitiveData } from '../src/common/security/redact.util';
import { DecisionEngineService } from '../src/modules/decision/decision-engine.service';
import { ActionDecision, OperatingMode, SuggestionStatus } from '@prisma/client';
import { AIAnalysisOutput } from '../src/modules/ai/interfaces/ai-provider.interface';

describe('Security Utilities', () => {
  it('should encrypt and decrypt secrets cleanly with AES-256-GCM', () => {
    const plainToken = 'pk_282676290_TEST_TOKEN_SECRET_123';
    const encrypted = encryptSecret(plainToken);
    expect(encrypted).not.toEqual(plainToken);
    expect(encrypted.split(':').length).toBe(3);

    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toBe(plainToken);
  });

  it('should redact sensitive API tokens and credentials from code snippets', () => {
    const rawTokens = 'Token: pk_282676290_GCSN2I4G8KKJ8SBA0GF6X11IM4N2B731 and sk-abcdef1234567890abcdef1234567890';
    const sanitized = redactSensitiveData(rawTokens);
    expect(sanitized).not.toContain('pk_282676290_GCSN2I4G8KKJ8SBA0GF6X11IM4N2B731');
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

  it('should auto-approve when confidence is high and mode is AUTOMATIC', () => {
    const config: any = {
      operatingMode: OperatingMode.AUTOMATIC,
      autoApproveMinScore: 0.8,
      branchFilters: ['main'],
    };

    const res = engine.evaluate(baseAiOutput, config, 'main');
    expect(res.action).toBe(ActionDecision.CREATE_TASK);
    expect(res.status).toBe(SuggestionStatus.APPROVED);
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
});
