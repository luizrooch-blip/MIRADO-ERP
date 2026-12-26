import crypto from 'crypto';

/**
 * Hashes password using per-user random salt with scrypt.
 * Format: `scrypt:<saltHex>:<derivedKeyHex>`
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against either a modern `scrypt:<salt>:<hash>`
 * or a legacy SHA-256 hex digest.
 */
export function verifyPassword(password: string, storedHash: string): { valid: boolean; needsRehash: boolean } {
  if (!password || !storedHash || typeof storedHash !== 'string') {
    return { valid: false, needsRehash: false };
  }

  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, salt, expectedHex] = parts;
    try {
      const derivedBuf = crypto.scryptSync(password, salt, 64);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (derivedBuf.length !== expectedBuf.length) {
        return { valid: false, needsRehash: false };
      }
      return { valid: crypto.timingSafeEqual(derivedBuf, expectedBuf), needsRehash: false };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }

  // Legacy SHA-256 support (auto-migrated on login)
  const legacyHash = crypto.createHash('sha256').update(password + 'atelie-salt-2026').digest('hex');
  try {
    const legacyBuf = Buffer.from(legacyHash, 'hex');
    const storedBuf = Buffer.from(storedHash, 'hex');
    if (legacyBuf.length === storedBuf.length && crypto.timingSafeEqual(legacyBuf, storedBuf)) {
      return { valid: true, needsRehash: true };
    }
  } catch {
    // ignore malformed hex
  }
  return { valid: false, needsRehash: false };
}
