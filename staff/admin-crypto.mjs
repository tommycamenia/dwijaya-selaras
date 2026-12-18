import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

export const validAdminKey = key => typeof key === 'string' && /^[0-9a-f]{64}$/i.test(key);

export function seal(key, purpose, data) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  cipher.setAAD(Buffer.from(purpose));
  const body = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(data))), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

export function unseal(key, purpose, value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{39,2048}$/.test(value)) return null;
  try {
    const body = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), body.subarray(0, 12));
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(body.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(body.subarray(28)), decipher.final()]).toString());
  } catch { return null; }
}

export const authenticatorSeed = () => randomBytes(20).toString('hex');

export function base32Seed(seed) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...Buffer.from(seed, 'hex')].map(byte => byte.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{5}/g).map(bit => alphabet[Number.parseInt(bit, 2)]).join('');
}

export function totp(seed, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', Buffer.from(seed, 'hex')).update(counter).digest();
  const offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export function matchingStep(seed, code, now) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30);
  return [current + 1, current, current - 1].find(step => step >= 0 &&
    timingSafeEqual(Buffer.from(totp(seed, step)), Buffer.from(code))) ?? null;
}

export const recoveryCodes = () => Array.from({ length: 8 }, () => randomBytes(12).toString('hex').match(/.{6}/g).join('-'));

export function normalizeRecoveryCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toLowerCase().replaceAll('-', '');
  return /^[a-f0-9]{24}$/.test(code) ? code : null;
}
