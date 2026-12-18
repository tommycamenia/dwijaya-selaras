import { randomBytes } from 'node:crypto';
import { digest, hashPassword, newToken, one, passwordValid, permitLogin, readToken,
  sessionCookie, verifyPassword } from './auth.mjs';
import { isOwner } from './access.mjs';

const sessionAge = 4 * 60 * 60;
const emailValue = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validEmail = email => email.length <= 254 && /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email);
const reply = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const error = (code, status) => reply({ error: code }, status);
const invalid = () => error('invalid_admin_credentials', 401);
const account = (db, email) => one(db.prepare('SELECT password_hash,recovery_hashes,generation FROM super_admin WHERE id=1 AND email=?').bind(email));

function recoveryCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toLowerCase().replaceAll('-', '');
  return /^[a-f0-9]{24}$/.test(code) ? code : null;
}

function recoverySet() {
  const raw = Array.from({ length: 8 }, () => randomBytes(12).toString('hex'));
  return { codes: raw.map(code => code.match(/.{6}/g).join('-')), hashes: JSON.stringify(raw.map(digest)) };
}

export async function canConfigureAdmin(db, identity) {
  return isOwner(identity) && !(await one(db.prepare('SELECT id FROM super_admin WHERE id=1')));
}

async function activate(db, email, password, now) {
  const hash = await hashPassword(password);
  const { codes, hashes } = recoverySet();
  const [created] = await db.batch([
    db.prepare(`INSERT INTO super_admin(id,email,password_hash,authenticator,recovery_hashes,last_step)
      VALUES (1,?,?,'',?,-1) ON CONFLICT(id) DO NOTHING`).bind(email, hash, hashes),
    db.prepare(`INSERT INTO super_admin_audit(id,event,created_at)
      SELECT ?,'super_admin.activated',? FROM super_admin WHERE id=1 AND password_hash=?`)
      .bind(crypto.randomUUID(), now, hash),
  ]);
  return created.meta.changes ? reply({ ok: true, codes }, 201) : error('forbidden', 403);
}

async function login(db, request, admin, password, now) {
  if (!(await verifyPassword(password, admin?.password_hash))) return invalid();
  const token = newToken();
  const hash = digest(token);
  const previous = digest(readToken(request) ?? '');
  const [inserted] = await db.batch([
    db.prepare(`INSERT INTO super_admin_sessions(token_hash,generation,expires_at)
      SELECT ?,generation,? FROM super_admin WHERE id=1 AND generation=?`).bind(hash, now + sessionAge, admin.generation),
    db.prepare(`DELETE FROM super_admin_sessions WHERE expires_at<=? OR
      (token_hash=? AND EXISTS (SELECT 1 FROM super_admin_sessions WHERE token_hash=?))`).bind(now, previous, hash),
    db.prepare(`DELETE FROM staff_sessions WHERE token_hash=? AND EXISTS (SELECT 1 FROM super_admin_sessions WHERE token_hash=?)`)
      .bind(previous, hash),
  ]);
  return inserted.meta.changes ? reply({ ok: true }, 200, { 'set-cookie': sessionCookie(token, sessionAge) }) : invalid();
}

async function recover(db, admin, input, now) {
  const code = recoveryCode(input.recoveryCode);
  if (!code || !admin || !JSON.parse(admin.recovery_hashes).includes(digest(code))) return invalid();
  if (await verifyPassword(input.password, admin.password_hash)) return error('invalid_admin_password', 400);
  const hash = await hashPassword(input.password);
  const { codes, hashes } = recoverySet();
  const [updated] = await db.batch([
    db.prepare(`UPDATE super_admin SET password_hash=?,recovery_hashes=?,generation=generation+1,last_session_hash=NULL
      WHERE id=1 AND generation=?`).bind(hash, hashes, admin.generation),
    db.prepare('DELETE FROM super_admin_sessions WHERE generation < (SELECT generation FROM super_admin WHERE id=1)'),
    db.prepare(`INSERT INTO super_admin_audit(id,event,created_at)
      SELECT ?,'super_admin.recovered',? FROM super_admin WHERE id=1 AND password_hash=?`)
      .bind(crypto.randomUUID(), now, hash),
  ]);
  return updated.meta.changes ? reply({ ok: true, codes }) : invalid();
}

export async function handleAdminAction(db, request, input, identity, now) {
  const { action, password } = input;
  if (!['admin-setup', 'admin-login', 'admin-recover'].includes(action)) return error('invalid_fields', 400);
  if (action === 'admin-setup' && !(await canConfigureAdmin(db, identity))) return error('forbidden', 403);
  const email = emailValue(input.email);
  if (!validEmail(email)) return invalid();
  if (!passwordValid(password)) return action === 'admin-login' ? invalid() : error('invalid_admin_password', 400);
  if (!(await permitLogin(db, request, 'admin:' + email, now))) return error('too_many_attempts', 429);
  if (action === 'admin-setup') return activate(db, email, password, now);
  const admin = await account(db, email);
  return action === 'admin-login' ? login(db, request, admin, password, now) : recover(db, admin, input, now);
}
