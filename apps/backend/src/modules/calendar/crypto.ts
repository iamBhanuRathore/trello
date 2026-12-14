import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { env } from '../../lib/env';

function tokenKey(): Buffer {
  const key =
    env.CALENDAR_TOKEN_KEY ||
    (env.NODE_ENV === 'test' ? process.env.CALENDAR_TOKEN_KEY : undefined);
  if (!key) {
    throw new Error('CALENDAR_TOKEN_KEY must be set (generate: openssl rand -base64 32)');
  }
  return createHash('sha256').update(key).digest();
}

/** Bind OAuth state to the initiating user so callbacks can't be re-targeted. */
export function signState(payload: { userId: string; organizationId: string }): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, nonce: randomBytes(8).toString('hex') })
  ).toString('base64url');
  const sig = createHmac('sha256', tokenKey()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyState(state: string): { userId: string; organizationId: string } {
  const [data, sig] = (state || '').split('.');
  if (!data || !sig) throw new Error('Invalid OAuth state');
  const expected = createHmac('sha256', tokenKey()).update(data).digest();
  const actual = Buffer.from(sig, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error('Invalid OAuth state signature');
  }
  const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  if (!parsed.userId || !parsed.organizationId) throw new Error('Invalid OAuth state payload');
  return parsed;
}

/** AES-256-GCM at-rest encryption for OAuth refresh tokens. */
export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${ct.toString('base64url')}.${tag.toString('base64url')}`;
}

export function decryptToken(enc: string): string {
  const [ivB64, ctB64, tagB64] = (enc || '').split('.');
  if (!ivB64 || !ctB64 || !tagB64) throw new Error('Malformed encrypted token');
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ctB64, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
