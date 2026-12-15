"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encryptSecret = encryptSecret;
exports.decryptSecret = decryptSecret;
exports.verifyGithubSignature = verifyGithubSignature;
var crypto = require("crypto");
var ALGORITHM = 'aes-256-gcm';
var DEFAULT_SECRET = process.env.ENCRYPTION_KEY || 'gcb_default_secure_encryption_key_32bytes_len!';
function getKey(secretKey) {
    var secret = secretKey || DEFAULT_SECRET;
    return crypto.createHash('sha256').update(secret).digest();
}
function encryptSecret(plainText, secretKey) {
    if (!plainText)
        return '';
    var iv = crypto.randomBytes(16);
    var cipher = crypto.createCipheriv(ALGORITHM, getKey(secretKey), iv);
    var encrypted = cipher.update(plainText, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    var authTag = cipher.getAuthTag().toString('hex');
    // Format: iv:authTag:encryptedContent
    return "".concat(iv.toString('hex'), ":").concat(authTag, ":").concat(encrypted);
}
function decryptSecret(encryptedPayload, secretKey) {
    if (!encryptedPayload)
        return '';
    var parts = encryptedPayload.split(':');
    if (parts.length !== 3) {
        // If not matching format, assume plain (e.g. initial dev or unencrypted migration)
        return encryptedPayload;
    }
    var ivHex = parts[0], authTagHex = parts[1], encryptedHex = parts[2];
    var iv = Buffer.from(ivHex, 'hex');
    var authTag = Buffer.from(authTagHex, 'hex');
    var decipher = crypto.createDecipheriv(ALGORITHM, getKey(secretKey), iv);
    decipher.setAuthTag(authTag);
    var decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}
function verifyGithubSignature(payloadBuffer, signatureHeader, secret) {
    if (!signatureHeader || !secret)
        return false;
    var hmac = crypto.createHmac('sha256', secret);
    var payload = Buffer.isBuffer(payloadBuffer) ? payloadBuffer : Buffer.from(payloadBuffer);
    var digest = 'sha256=' + hmac.update(payload).digest('hex');
    var checksum = Buffer.from(digest, 'utf8');
    var signature = Buffer.from(signatureHeader, 'utf8');
    if (checksum.length !== signature.length) {
        return false;
    }
    return crypto.timingSafeEqual(checksum, signature);
}
