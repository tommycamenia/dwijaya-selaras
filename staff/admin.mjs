import { randomBytes } from 'node:crypto';
import { dashboardIdentity, digest, hashPassword, newToken, one, passwordValid, permitLogin, readToken,
  sessionCookie, superAdminActor, verifyPassword } from './auth.mjs';
import { hasAdminAccess } from './access.mjs';

const sessionAge = 4 * 60 * 60;
const emailValue = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validEmail = email => email.length <= 254 && /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email);
const reply = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const error = (code, status) => reply({ error: code }, status);
const invalid = () => error('invalid_admin_credentials', 401);
const account = (db, email) => one(db.prepare('SELECT id,password_hash,recovery_hashes,generation FROM super_admin WHERE email=?').bind(email));

function recoveryCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toLowerCase().replaceAll('-', '');
  return /^[a-f0-9]{24}$/.test(code) ? code : null;
}

function recoverySet() {
  const raw = Array.from({ length: 8 }, () => randomBytes(12).toString('hex'));
  return { codes: raw.map(code => code.match(/.{6}/g).join('-')), hashes: JSON.stringify(raw.map(digest)) };
}

async function login(db, request, admin, password, now) {
  if (!(await verifyPassword(password, admin?.password_hash))) return invalid();
  const token = newToken();
  const hash = digest(token);
  const previous = digest(readToken(request) ?? '');
  const [inserted] = await db.batch([
    db.prepare(`INSERT INTO super_admin_sessions(token_hash,generation,expires_at,admin_id)
      SELECT ?,generation,?,id FROM super_admin WHERE id=? AND generation=?`).bind(hash, now + sessionAge, admin.id, admin.generation),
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
      WHERE id=? AND generation=?`).bind(hash, hashes, admin.id, admin.generation),
    db.prepare('DELETE FROM super_admin_sessions WHERE admin_id=? AND generation < (SELECT generation FROM super_admin WHERE id=?)')
      .bind(admin.id, admin.id),
    db.prepare(`INSERT INTO super_admin_audit(id,event,created_at,actor,admin_id)
      SELECT ?,'super_admin.recovered',?,?,id FROM super_admin WHERE id=? AND password_hash=?`)
      .bind(crypto.randomUUID(), now, superAdminActor(admin.id), admin.id, hash),
  ]);
  return updated.meta.changes ? reply({ ok: true, codes }) : invalid();
}

async function create(db, request, actor, email, password, now) {
  const hash = await hashPassword(password);
  const { codes, hashes } = recoverySet();
  const [created] = await db.batch([
    db.prepare(`INSERT INTO super_admin(email,password_hash,authenticator,recovery_hashes,last_step)
      SELECT ?,?,'',?,-1 WHERE EXISTS (SELECT 1 FROM super_admin_sessions s JOIN super_admin a
        ON a.id=s.admin_id AND a.generation=s.generation WHERE s.token_hash=? AND s.admin_id=? AND s.expires_at>?)
      ON CONFLICT(email) DO NOTHING`).bind(email, hash, hashes, digest(readToken(request)), actor.adminId, now),
    db.prepare(`INSERT INTO super_admin_audit(id,event,created_at,actor,admin_id)
      SELECT ?,'super_admin.created',?,?,id FROM super_admin WHERE email=? AND password_hash=?`)
      .bind(crypto.randomUUID(), now, actor.id, email, hash),
  ]);
  if (created.meta.changes) return reply({ codes }, 201);
  return hasAdminAccess(await dashboardIdentity(request, db)) ? error('email_exists', 409) : error('forbidden', 403);
}

export async function handleAdminAction(db, request, input, now) {
  const { action, password } = input;
  if (!['admin-login', 'admin-recover', 'admin-create'].includes(action)) return error('invalid_fields', 400);
  const actor = action === 'admin-create' ? await dashboardIdentity(request, db) : null;
  if (action === 'admin-create' && !hasAdminAccess(actor)) return error('forbidden', 403);
  const email = emailValue(input.email);
  if (!validEmail(email)) return action === 'admin-create' ? error('invalid_fields', 400) : invalid();
  if (!passwordValid(password)) return action === 'admin-login' ? invalid() : error('invalid_admin_password', 400);
  if (!(await permitLogin(db, request, 'admin:' + email, now))) return error('too_many_attempts', 429);
  if (action === 'admin-create') return create(db, request, actor, email, password, now);
  const admin = await account(db, email);
  return action === 'admin-login' ? login(db, request, admin, password, now) : recover(db, admin, input, now);
}
