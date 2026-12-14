/**
 * Pure unit tests for RFC 6238 TOTP generation/verification, Base32 encoding,
 * single-use recovery codes, and MFA challenge JWT audience isolation.
 */
import { describe, it, expect } from 'bun:test';
import {
  encodeBase32,
  decodeBase32,
  generateTotpSecret,
  buildOtpAuthUri,
  computeTotpCode,
  verifyTotpCode,
  generateRecoveryCodes,
  hashRecoveryCode,
  consumeRecoveryCode,
} from './totp';
import {
  signMfaChallengeToken,
  verifyMfaChallengeToken,
  verifyAccessToken,
  verifyOnboardingToken,
  signAccessToken,
} from '../../middleware/auth';

// RFC 6238 SHA-1 test seed: ASCII "12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
const RFC_SECRET = encodeBase32(Buffer.from('12345678901234567890', 'ascii'));

describe('TOTP (RFC 6238) & Base32 helpers', () => {
  it('encodes and decodes Base32 round-trip cleanly', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(decodeBase32(RFC_SECRET.toLowerCase()).toString('ascii')).toBe('12345678901234567890');
    const generated = generateTotpSecret();
    expect(generated.length).toBeGreaterThanOrEqual(32);
    expect(decodeBase32(generated).length).toBe(20);
  });

  it('matches official RFC 6238 SHA-1 6-digit test vectors', () => {
    // Time = 59s -> step 1 -> 94287082 -> 287082
    expect(computeTotpCode(RFC_SECRET, 1)).toBe('287082');
    // Time = 1111111109s -> step 37037036 -> 07081804 -> 081804
    expect(computeTotpCode(RFC_SECRET, 37_037_036)).toBe('081804');
    // Time = 1234567890s -> step 41152263 -> 89005924 -> 005924
    expect(computeTotpCode(RFC_SECRET, 41_152_263)).toBe('005924');
  });

  it('verifies codes within ±1 clock skew step and rejects replay on same/older step', () => {
    const nowMs = 1_700_000_000_000;
    const step = Math.floor(nowMs / 1000 / 30);
    const currentCode = computeTotpCode(RFC_SECRET, step);
    const prevCode = computeTotpCode(RFC_SECRET, step - 1);
    const staleCode = computeTotpCode(RFC_SECRET, step - 3);

    const okCurrent = verifyTotpCode(RFC_SECRET, ` ${currentCode} `, { nowMs });
    expect(okCurrent).toEqual({ valid: true, matchedStep: step });

    const okSkew = verifyTotpCode(RFC_SECRET, prevCode, { nowMs });
    expect(okSkew).toEqual({ valid: true, matchedStep: step - 1 });

    // Stale (>1 step old) fails
    expect(verifyTotpCode(RFC_SECRET, staleCode, { nowMs })).toEqual({ valid: false });

    // Replay of already-used step fails
    expect(verifyTotpCode(RFC_SECRET, currentCode, { nowMs, lastUsedStep: step })).toEqual({
      valid: false,
    });
    expect(verifyTotpCode(RFC_SECRET, prevCode, { nowMs, lastUsedStep: step })).toEqual({
      valid: false,
    });
  });

  it('builds valid otpauth:// URI for authenticator apps', () => {
    const uri = buildOtpAuthUri({
      secret: 'ABCDEF234567',
      email: 'alice+work@acme.corp',
    });
    expect(uri).toBe(
      'otpauth://totp/Boardly:alice%2Bwork%40acme.corp?secret=ABCDEF234567&issuer=Boardly&algorithm=SHA1&digits=6&period=30'
    );
  });

  it('generates and burns single-use backup recovery codes safely', () => {
    const codes = generateRecoveryCodes(8);
    expect(codes).toHaveLength(8);
    for (const c of codes) {
      expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    }
    const hashes = codes.map((c) => hashRecoveryCode(c));

    // Works case-insensitively and without hyphen
    const stripped = codes[2]!.replace('-', '').toLowerCase();
    const firstUse = consumeRecoveryCode(hashes, stripped);
    expect(firstUse.matched).toBe(true);
    expect(firstUse.remainingHashes).toHaveLength(7);

    // Same recovery code cannot be reused
    const secondUse = consumeRecoveryCode(firstUse.remainingHashes, codes[2]!);
    expect(secondUse.matched).toBe(false);
    expect(secondUse.remainingHashes).toHaveLength(7);
  });

  it('isolates mfaToken audience from API and onboarding JWT verifiers', async () => {
    const mfaToken = await signMfaChallengeToken({ userId: 'u-1', email: 'u@e.com' });
    expect(await verifyMfaChallengeToken(mfaToken)).toEqual({ userId: 'u-1', email: 'u@e.com' });
    await expect(verifyAccessToken(mfaToken)).rejects.toThrow();
    await expect(verifyOnboardingToken(mfaToken)).rejects.toThrow();

    const apiToken = await signAccessToken({
      userId: 'u-1',
      organizationId: 'org-1',
      isPlatformAdmin: false,
    });
    await expect(verifyMfaChallengeToken(apiToken)).rejects.toThrow();
  });
});
