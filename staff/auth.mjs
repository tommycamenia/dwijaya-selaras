import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { isOwner } from './access.mjs';

export const cookieName = '__Host-dwijaya-staff';
export const sessionLifetime = 8 * 60 * 60;
export const temporaryLifetime = 24 * 60 * 60;
export const seconds = () => Math.floor(Date.now() / 1000);
const scryptParameters = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const hex = bytes => bytes.toString('hex');
const derive = (password, salt) => new Promise((resolve, reject) => {
  scrypt(password, salt, 32, scryptParameters, (error, result) => error ? reject(error) : resolve(result));
});

export const passwordValid = password => typeof password === 'string' && password.length >= 15 &&
  password.length <= 128 && Boolean(password.trim());

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return 'scrypt-v1:' + hex(salt) + ':' + hex(await derive(password, salt));
}

export async function verifyPassword(password, encoded) {
  const [, salt, expected] = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{64})$/.exec(encoded ?? '') ?? [];
  const actual = await derive(password, Buffer.from(salt ?? '0'.repeat(32), 'hex'));
  const matches = timingSafeEqual(actual, Buffer.from(expected ?? '0'.repeat(64), 'hex'));
  return Boolean(expected && matches);
}

export const digest = value => createHash('sha256').update(value).digest('hex');
export const newToken = () => hex(randomBytes(32));
export const sessionCookie = (token = '', age = sessionLifetime) =>
  cookieName + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + age;
export function readToken(request) {
  return (request.headers.get('cookie') ?? '').match(new RegExp('(?:^|;\\s*)' + cookieName + '=([a-f0-9]{64})(?:;|$)'))?.[1];
}

export async function endStaffSession(request, db) {
  const token = readToken(request);
  if (token) {
    const hash = digest(token);
    await db.batch([
      db.prepare('DELETE FROM staff_sessions WHERE token_hash=?').bind(hash),
      db.prepare('DELETE FROM super_admin_sessions WHERE token_hash=?').bind(hash),
    ]);
  }
  return sessionCookie('', 0);
}

const one = async statement => (await statement.all()).results[0];
export { one };

export async function permitLogin(db, request, email, now) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const interval = Math.floor(now / 900);
  const count = scope => db.prepare(`INSERT INTO staff_login_limits(bucket,expires_at,attempts) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts`)
    .bind(digest(scope + ':' + interval), (interval + 1) * 900);
  const [, device, account] = await db.batch([
    db.prepare('DELETE FROM staff_login_limits WHERE expires_at<=?').bind(now), count('ip:' + ip), count('email:' + email),
  ]);
  return device.results[0].attempts <= 60 && account.results[0].attempts <= 10;
}

export function siteOwner(request) {
  const identity = { id: request.headers.get('oai-authenticated-user-id'), email: request.headers.get('oai-authenticated-user-email') };
  return isOwner(identity) ? identity : null;
}

export async function staffIdentity(request, db, now = seconds()) {
  const token = readToken(request);
  if (!token) return null;
  const row = await one(db.prepare(`SELECT u.id,u.name,u.email,u.must_change,u.password_version,u.temporary_until
    FROM staff_sessions s JOIN staff_users u ON u.id=s.staff_id
    WHERE s.token_hash=? AND s.expires_at>? AND s.password_version=u.password_version AND u.active=1
    AND (u.must_change=0 OR u.temporary_until>?)`).bind(digest(token), now, now));
  if (!row) return null;
  const assignments = (await db.prepare('SELECT role,division FROM staff_assignments WHERE staff_id=? ORDER BY division,role')
    .bind(row.id).all()).results;
  return { kind: 'staff', id: row.id, fullName: row.name, email: row.email, mustChange: Boolean(row.must_change),
    version: row.password_version, assignments };
}

export async function dashboardIdentity(request, db) {
  const token = readToken(request);
  if (!token) return siteOwner(request);
  const admin = await one(db.prepare(`SELECT a.email FROM super_admin_sessions s JOIN super_admin a
    ON a.id=1 AND a.generation=s.generation WHERE s.token_hash=? AND s.expires_at>?`).bind(digest(token), seconds()));
  if (admin) return { id: 'super-admin', email: admin.email, kind: 'super-admin' };
  return staffIdentity(request, db);
}
