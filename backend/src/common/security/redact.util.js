"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redactSensitiveData = redactSensitiveData;
/**
 * Redacts secrets, private keys, authorization tokens, passwords, and API keys
 * from code diffs or commit messages before sending to AI providers.
 */
function redactSensitiveData(text) {
    if (!text)
        return '';
    var sanitized = text;
    // Patterns for typical secrets
    var patterns = [
        // ClickUp token
        { regex: /pk_\d+_[A-Za-z0-9_-]+/g, replacement: '[REDACTED_CLICKUP_TOKEN]' },
        // GitHub token (ghp, gho, ghu, ghs, ghr)
        { regex: /gh[pousr]_[A-Za-z0-9_]{36,255}/g, replacement: '[REDACTED_GITHUB_TOKEN]' },
        // OpenAI API keys
        { regex: /sk-[a-zA-Z0-9]{32,64}/g, replacement: '[REDACTED_OPENAI_KEY]' },
        // Generic API Keys / Secrets assignment in code or env
        { regex: /(api[_-]?key|secret|token|password|auth[_-]?token|private[_-]?key)\s*[:=]\s*['"][^'"\s]{8,}['"]/gi,
            replacement: '$1="[REDACTED_SECRET]"' },
        // AWS Access Key ID
        { regex: /(?:A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}/g, replacement: '[REDACTED_AWS_KEY]' },
        // Private Key blocks (RSA, EC, PGP)
        { regex: /-----BEGIN[ A-Z_-]+PRIVATE KEY-----[^-]+-----END[ A-Z_-]+PRIVATE KEY-----/gs, replacement: '[REDACTED_PRIVATE_KEY_BLOCK]' },
        // Basic / Bearer Authorization headers
        { regex: /Bearer\s+[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, replacement: 'Bearer [REDACTED_JWT_TOKEN]' },
    ];
    for (var _i = 0, patterns_1 = patterns; _i < patterns_1.length; _i++) {
        var _a = patterns_1[_i], regex = _a.regex, replacement = _a.replacement;
        sanitized = sanitized.replace(regex, replacement);
    }
    return sanitized;
}
