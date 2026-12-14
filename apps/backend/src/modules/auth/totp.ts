import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Encodes raw bytes using RFC 4648 Base32 (no padding) for authenticator apps.
 */
export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]!;
  }
  return output;
}

/**
 * Decodes an RFC 4648 Base32 string (case-insensitive, spaces/padding tolerated).
 */
export function decodeBase32(secret: string): Buffer {
  const cleaned = secret.replace(/[\s=-]+/g, '').toUpperCase();
  if (!cleaned) throw new Error('Invalid empty Base32 secret');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid Base32 character: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(byteLength = 20): string {
  return encodeBase32(randomBytes(byteLength));
}

export function buildOtpAuthUri(opts: { secret: string; email: string; issuer?: string }): string {
  const issuer = opts.issuer ?? 'Boardly';
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(opts.email)}`;
  return (
    `otpauth://totp/${label}` +
    `?secret=${encodeURIComponent(opts.secret)}` +
    `&issuer=${encodeURIComponent(issuer)}` +
    `&algorithm=SHA1&digits=6&period=30`
  );
}

export function totpStepAt(nowMs = Date.now(), periodSeconds = 30): number {
  return Math.floor(nowMs / 1000 / periodSeconds);
}

/**
 * Computes a zero-padded RFC 6238 HMAC-SHA1 TOTP code for a discrete counter step.
 */
export function computeTotpCode(secret: string, step: number, digits = 6): string {
  const key = decodeBase32(secret);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const bin =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  return String(bin % 10 ** digits).padStart(digits, '0');
}

/**
 * Verifies a 6-digit TOTP code with bounded clock-skew window (±1 step default)
 * and replay protection against `lastUsedStep`.
 */
export function verifyTotpCode(
  secret: string,
  rawCode: string,
  opts: { nowMs?: number; lastUsedStep?: number | null; window?: number } = {}
): { valid: boolean; matchedStep?: number } {
  const normalized = rawCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false };
  }
  const currentStep = totpStepAt(opts.nowMs ?? Date.now());
  const window = opts.window ?? 1;
  const candidateBuf = Buffer.from(normalized, 'utf8');

  for (let delta = -window; delta <= window; delta++) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expected = computeTotpCode(secret, step);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === candidateBuf.length && timingSafeEqual(expectedBuf, candidateBuf)) {
      if (
        opts.lastUsedStep !== undefined &&
        opts.lastUsedStep !== null &&
        step <= opts.lastUsedStep
      ) {
        return { valid: false };
      }
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false };
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = randomBytes(8);
    let chars = '';
    for (let j = 0; j < 8; j++) {
      chars += RECOVERY_ALPHABET[bytes[j]! % RECOVERY_ALPHABET.length]!;
    }
    codes.push(`${chars.slice(0, 4)}-${chars.slice(4, 8)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function hashRecoveryCode(raw: string): string {
  return createHash('sha256').update(normalizeRecoveryCode(raw)).digest('hex');
}

/**
 * Constant-time checks `rawCode` against stored SHA-256 recovery hashes,
 * returning the remaining unconsumed hashes if matched.
 */
export function consumeRecoveryCode(
  hashes: string[] | null | undefined,
  rawCode: string
): { matched: boolean; remainingHashes: string[] } {
  const list = Array.isArray(hashes) ? hashes : [];
  const normalized = normalizeRecoveryCode(rawCode);
  if (normalized.length < 6 || list.length === 0) {
    return { matched: false, remainingHashes: list };
  }
  const candidateBuf = Buffer.from(hashRecoveryCode(normalized), 'hex');
  let matchedIdx = -1;
  for (let i = 0; i < list.length; i++) {
    try {
      const storedBuf = Buffer.from(list[i]!, 'hex');
      if (
        storedBuf.length === candidateBuf.length &&
        timingSafeEqual(storedBuf, candidateBuf) &&
        matchedIdx === -1
      ) {
        matchedIdx = i;
      }
    } catch {
      // Ignore malformed entry safely
    }
  }
  if (matchedIdx === -1) {
    return { matched: false, remainingHashes: list };
  }
  return {
    matched: true,
    remainingHashes: list.filter((_, idx) => idx !== matchedIdx),
  };
}
