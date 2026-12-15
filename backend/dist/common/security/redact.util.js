"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redactSensitiveData = redactSensitiveData;
function redactSensitiveData(text) {
    if (!text)
        return '';
    let sanitized = text;
    const patterns = [
        { regex: /pk_\d+_[A-Za-z0-9_-]+/g, replacement: '[REDACTED_CLICKUP_TOKEN]' },
        { regex: /gh[pousr]_[A-Za-z0-9_]{36,255}/g, replacement: '[REDACTED_GITHUB_TOKEN]' },
        { regex: /sk-[a-zA-Z0-9]{32,64}/g, replacement: '[REDACTED_OPENAI_KEY]' },
        { regex: /(api[_-]?key|secret|token|password|auth[_-]?token|private[_-]?key)\s*[:=]\s*['"][^'"\s]{8,}['"]/gi,
            replacement: '$1="[REDACTED_SECRET]"' },
        { regex: /(?:A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}/g, replacement: '[REDACTED_AWS_KEY]' },
        { regex: /-----BEGIN[ A-Z_-]+PRIVATE KEY-----[^-]+-----END[ A-Z_-]+PRIVATE KEY-----/gs, replacement: '[REDACTED_PRIVATE_KEY_BLOCK]' },
        { regex: /Bearer\s+[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, replacement: 'Bearer [REDACTED_JWT_TOKEN]' },
    ];
    for (const { regex, replacement } of patterns) {
        sanitized = sanitized.replace(regex, replacement);
    }
    return sanitized;
}
//# sourceMappingURL=redact.util.js.map