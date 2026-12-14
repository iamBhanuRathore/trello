import { and, eq, isNull, lt, or } from 'drizzle-orm';
import type { Database } from '../../db/index';
import { users } from '../../db/schema/index';
import { bumpUserCache } from '../../lib/cache';
import { decryptSecret, encryptSecret } from '../../lib/secret-box';
import { verifyMfaChallengeToken } from '../../middleware/auth';
import { httpError, type RefreshContext } from './auth-common';
import { finalizePasswordSignIn } from './auth-lifecycle';
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  verifyTotpCode,
} from './totp';

async function loadActiveUser(db: Database, userId: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);
  if (!user) throw httpError(404, 'User not found');
  if (user.deactivatedAt) {
    throw httpError(403, 'Your account has been deactivated. Please contact support.');
  }
  return user;
}

async function assertValidUserPasswordIfSet(
  user: typeof users.$inferSelect,
  password: string | undefined
) {
  if (!user.passwordHash) return;
  if (!password) {
    throw httpError(400, 'Current password is required to modify two-factor authentication');
  }
  const ok = await Bun.password.verify(password, user.passwordHash);
  if (!ok) {
    throw httpError(401, 'Current password is incorrect');
  }
}

export async function getTwoFactorStatus(db: Database, userId: string) {
  const user = await loadActiveUser(db, userId);
  return {
    enabled: Boolean(user.twoFactorEnabled),
    remainingRecoveryCodes: Array.isArray(user.twoFactorRecoveryHashes)
      ? user.twoFactorRecoveryHashes.length
      : 0,
  };
}

/**
 * Generates a fresh pending TOTP secret encrypted at rest. Does not turn on 2FA
 * until the user confirms with a live 6-digit code in `confirmTwoFactorSetup`.
 */
export async function beginTwoFactorSetup(db: Database, userId: string) {
  const user = await loadActiveUser(db, userId);
  if (user.twoFactorEnabled) {
    throw httpError(409, 'Two-factor authentication is already enabled');
  }

  const secret = generateTotpSecret();
  const encrypted = encryptSecret(secret);

  await db
    .update(users)
    .set({ twoFactorPendingSecret: encrypted, updatedAt: new Date() })
    .where(eq(users.id, user.id));

  return {
    secret,
    otpauthUri: buildOtpAuthUri({ secret, email: user.email }),
  };
}

/**
 * Verifies the live 6-digit TOTP against `twoFactorPendingSecret`, promotes it
 * to `twoFactorSecret`, enables 2FA, and returns 8 single-use recovery codes once.
 */
export async function confirmTwoFactorSetup(db: Database, userId: string, code: string) {
  const user = await loadActiveUser(db, userId);
  if (user.twoFactorEnabled) {
    throw httpError(409, 'Two-factor authentication is already enabled');
  }
  if (!user.twoFactorPendingSecret) {
    throw httpError(400, 'No pending two-factor setup found. Start setup first.');
  }

  const secret = decryptSecret(user.twoFactorPendingSecret);
  const verified = verifyTotpCode(secret, code);
  if (!verified.valid || verified.matchedStep === undefined) {
    throw httpError(
      400,
      'Invalid verification code. Check your authenticator clock and try again.'
    );
  }

  const recoveryCodes = generateRecoveryCodes(8);
  const recoveryHashes = recoveryCodes.map((c) => hashRecoveryCode(c));

  await db
    .update(users)
    .set({
      twoFactorEnabled: true,
      twoFactorSecret: encryptSecret(secret),
      twoFactorPendingSecret: null,
      twoFactorRecoveryHashes: recoveryHashes,
      twoFactorLastStep: verified.matchedStep,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  await bumpUserCache(user.id);

  return {
    enabled: true,
    recoveryCodes,
  };
}

/**
 * Replaces existing backup codes after checking password (if set) + live TOTP code.
 */
export async function regenerateTwoFactorRecoveryCodes(
  db: Database,
  userId: string,
  input: { password?: string; code: string }
) {
  const user = await loadActiveUser(db, userId);
  if (!user.twoFactorEnabled || !user.twoFactorSecret) {
    throw httpError(400, 'Two-factor authentication is not enabled');
  }
  await assertValidUserPasswordIfSet(user, input.password);

  const secret = decryptSecret(user.twoFactorSecret);
  const verified = verifyTotpCode(secret, input.code, { lastUsedStep: user.twoFactorLastStep });
  if (!verified.valid || verified.matchedStep === undefined) {
    throw httpError(400, 'Invalid authenticator code');
  }

  const recoveryCodes = generateRecoveryCodes(8);
  const recoveryHashes = recoveryCodes.map((c) => hashRecoveryCode(c));

  const updated = await db
    .update(users)
    .set({
      twoFactorRecoveryHashes: recoveryHashes,
      twoFactorLastStep: verified.matchedStep,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(users.id, user.id),
        or(isNull(users.twoFactorLastStep), lt(users.twoFactorLastStep, verified.matchedStep))
      )
    )
    .returning({ id: users.id });

  if (updated.length === 0) {
    throw httpError(409, 'Verification code already used. Wait for the next 30-second code.');
  }

  return { recoveryCodes };
}

/**
 * Disables 2FA after checking password (if set) and either a live TOTP code or a valid backup code.
 */
export async function disableTwoFactor(
  db: Database,
  userId: string,
  input: { password?: string; code: string }
) {
  const user = await loadActiveUser(db, userId);
  if (!user.twoFactorEnabled || !user.twoFactorSecret) {
    throw httpError(400, 'Two-factor authentication is not enabled');
  }
  await assertValidUserPasswordIfSet(user, input.password);

  const secret = decryptSecret(user.twoFactorSecret);
  const totpCheck = verifyTotpCode(secret, input.code, { lastUsedStep: user.twoFactorLastStep });
  if (!totpCheck.valid) {
    const recoveryCheck = consumeRecoveryCode(user.twoFactorRecoveryHashes, input.code);
    if (!recoveryCheck.matched) {
      throw httpError(400, 'Invalid authenticator or recovery code');
    }
  }

  await db
    .update(users)
    .set({
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorPendingSecret: null,
      twoFactorRecoveryHashes: null,
      twoFactorLastStep: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  await bumpUserCache(user.id);
  return { enabled: false };
}

/**
 * Completes password sign-in after verifying the scoped `mfaToken` alongside
 * either a fresh 6-digit TOTP code or a single-use backup recovery code.
 */
export async function verifyTwoFactorLogin(
  db: Database,
  input: { mfaToken: string; code: string },
  ctx: RefreshContext = {}
) {
  let mfa: { userId: string; email: string };
  try {
    mfa = await verifyMfaChallengeToken(input.mfaToken);
  } catch {
    throw httpError(401, 'Two-factor verification session expired. Please sign in again.');
  }

  const user = await loadActiveUser(db, mfa.userId);
  if (!user.twoFactorEnabled || !user.twoFactorSecret) {
    throw httpError(401, 'Two-factor authentication is no longer active. Sign in again.');
  }

  const secret = decryptSecret(user.twoFactorSecret);
  const trimmedCode = input.code.trim();
  const isSixDigitTotp = /^\d{6}$/.test(trimmedCode.replace(/\s+/g, ''));

  if (isSixDigitTotp) {
    const totpCheck = verifyTotpCode(secret, trimmedCode, {
      lastUsedStep: user.twoFactorLastStep,
    });
    if (!totpCheck.valid || totpCheck.matchedStep === undefined) {
      throw httpError(401, 'Invalid or expired authenticator code');
    }

    const [claimed] = await db
      .update(users)
      .set({ twoFactorLastStep: totpCheck.matchedStep, updatedAt: new Date() })
      .where(
        and(
          eq(users.id, user.id),
          eq(users.twoFactorEnabled, true),
          or(isNull(users.twoFactorLastStep), lt(users.twoFactorLastStep, totpCheck.matchedStep))
        )
      )
      .returning();
    if (!claimed) {
      throw httpError(401, 'Authenticator code already used. Wait for the next code.');
    }
    return finalizePasswordSignIn(db, claimed, ctx);
  }

  // Backup recovery code path (atomic single-use burn inside a transaction)
  const claimed = await db.transaction(async (tx) => {
    const [freshUser] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, user.id), isNull(users.deletedAt)))
      .limit(1);
    if (!freshUser || !freshUser.twoFactorEnabled) return null;

    const recovery = consumeRecoveryCode(freshUser.twoFactorRecoveryHashes, trimmedCode);
    if (!recovery.matched) return null;

    const [updated] = await tx
      .update(users)
      .set({ twoFactorRecoveryHashes: recovery.remainingHashes, updatedAt: new Date() })
      .where(eq(users.id, freshUser.id))
      .returning();
    return updated ?? null;
  });

  if (!claimed) {
    throw httpError(401, 'Invalid authenticator or backup recovery code');
  }

  return finalizePasswordSignIn(db, claimed, ctx);
}
