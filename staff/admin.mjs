import { digest, hashPassword, newToken, one, passwordValid, permitLogin, readToken,
  sessionCookie, verifyPassword } from './auth.mjs';
import { isOwner } from './access.mjs';
import { authenticatorSeed, base32Seed, matchingStep, normalizeRecoveryCode, recoveryCodes,
  seal, unseal, validAdminKey } from './admin-crypto.mjs';

const emailValue = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const sessionAge = 4 * 60 * 60;
const reply = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const error = (code, status) => reply({ error: code }, status);
const invalid = () => error('invalid_admin_credentials', 401);
const codesHash = codes => JSON.stringify(codes.map(code => digest(normalizeRecoveryCode(code))));
const account = (db, email) => one(db.prepare('SELECT * FROM super_admin WHERE id=1 AND email=?').bind(email));

export async function canConfigureAdmin(db, identity, key) {
  return isOwner(identity) && validAdminKey(key) &&
    !(await one(db.prepare('SELECT id FROM super_admin WHERE id=1')));
}

function prepareAuthenticator(key, purpose, data, now) {
  const seed = authenticatorSeed();
  const codes = recoveryCodes();
  return reply({ seed: base32Seed(seed), codes,
    ticket: seal(key, purpose, { ...data, seed, codes, expires: now + 600 }) });
}

function readTicket(key, purpose, token, now) {
  const data = unseal(key, purpose, token);
  return data?.expires > now ? data : null;
}

async function adminLogin(db, request, input, key, now) {
  const email = emailValue(input.email);
  if (!validEmail(email) || !passwordValid(input.password)) return invalid();
  if (!(await permitLogin(db, request, 'admin:' + email, now))) return error('too_many_attempts', 429);
  const admin = await account(db, email);
  if (!(await verifyPassword(input.password, admin?.password_hash))) return invalid();
  const seed = unseal(key, 'authenticator', admin.authenticator);
  const step = seed ? matchingStep(seed, input.code, now) : null;
  if (step === null || step <= admin.last_step) return invalid();

  const token = newToken();
  const hash = digest(token);
  const previous = digest(readToken(request) ?? '');
  const expires = now + sessionAge;
  const outcome = await db.batch([
    db.prepare(`UPDATE super_admin SET last_step=?,last_session_hash=? WHERE id=1 AND generation=? AND last_step<?`)
      .bind(step, hash, admin.generation, step),
    db.prepare(`INSERT INTO super_admin_sessions(token_hash,generation,expires_at)
      SELECT ?,generation,? FROM super_admin WHERE id=1 AND last_session_hash=?`).bind(hash, expires, hash),
    db.prepare('DELETE FROM super_admin_sessions WHERE expires_at<=? OR (token_hash=? AND EXISTS (SELECT 1 FROM super_admin_sessions WHERE token_hash=?))')
      .bind(now, previous, hash),
    db.prepare('DELETE FROM staff_sessions WHERE token_hash=? AND EXISTS (SELECT 1 FROM super_admin_sessions WHERE token_hash=?)')
      .bind(previous, hash),
  ]);
  return outcome[1].meta.changes ? reply({ ok: true }, 200, { 'set-cookie': sessionCookie(token, sessionAge) }) : invalid();
}

async function finishSetup(db, request, input, actor, key, now) {
  const data = readTicket(key, 'setup', input.ticket, now);
  if (!data || data.actor !== actor.id) return error('admin_setup_expired', 400);
  if (!(await permitLogin(db, request, 'admin-setup:' + actor.id, now))) return error('too_many_attempts', 429);
  if (!passwordValid(input.password)) return error('invalid_admin_password', 400);
  const step = matchingStep(data.seed, input.code, now);
  if (step === null) return error('invalid_admin_code', 400);
  const hash = await hashPassword(input.password);
  const [result] = await db.batch([
    db.prepare(`INSERT INTO super_admin(id,email,password_hash,authenticator,recovery_hashes,last_step)
      VALUES (1,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`)
      .bind(data.email, hash, seal(key, 'authenticator', data.seed), codesHash(data.codes), step),
    db.prepare(`INSERT INTO super_admin_audit(id,event,created_at)
      SELECT ?,'super_admin.activated',? FROM super_admin WHERE id=1 AND password_hash=?`)
      .bind(crypto.randomUUID(), now, hash),
  ]);
  return result.meta.changes ? reply({ ok: true }, 201) : error('forbidden', 403);
}

async function beginRecovery(db, request, input, key, now) {
  const email = emailValue(input.email);
  const code = normalizeRecoveryCode(input.recoveryCode);
  if (!validEmail(email) || !passwordValid(input.password) || !code) return invalid();
  if (!(await permitLogin(db, request, 'admin:' + email, now))) return error('too_many_attempts', 429);
  const admin = await account(db, email);
  if (!(await verifyPassword(input.password, admin?.password_hash)) ||
      !JSON.parse(admin.recovery_hashes).includes(digest(code))) return invalid();
  return prepareAuthenticator(key, 'recovery', { email, generation: admin.generation }, now);
}

async function finishRecovery(db, request, input, key, now) {
  const data = readTicket(key, 'recovery', input.ticket, now);
  if (!data) return error('admin_setup_expired', 400);
  if (!(await permitLogin(db, request, 'admin:' + data.email, now))) return error('too_many_attempts', 429);
  if (!passwordValid(input.password)) return error('invalid_admin_password', 400);
  const step = matchingStep(data.seed, input.code, now);
  if (step === null) return error('invalid_admin_code', 400);
  const admin = await account(db, data.email);
  if (!admin || admin.generation !== data.generation) return invalid();
  if (await verifyPassword(input.password, admin.password_hash)) return error('invalid_admin_password', 400);
  const hash = await hashPassword(input.password);
  const [result] = await db.batch([
    db.prepare(`UPDATE super_admin SET password_hash=?,authenticator=?,recovery_hashes=?,last_step=?,
      generation=generation+1,last_session_hash=NULL WHERE id=1 AND generation=?`)
      .bind(hash, seal(key, 'authenticator', data.seed), codesHash(data.codes), step, data.generation),
    db.prepare(`DELETE FROM super_admin_sessions WHERE generation < (SELECT generation FROM super_admin WHERE id=1)`),
    db.prepare(`INSERT INTO super_admin_audit(id,event,created_at)
      SELECT ?,'super_admin.recovered',? FROM super_admin WHERE id=1 AND password_hash=?`)
      .bind(crypto.randomUUID(), now, hash),
  ]);
  return result.meta.changes ? reply({ ok: true }) : invalid();
}

export async function handleAdminAction(db, request, input, identity, key, now) {
  if (!validAdminKey(key)) return error('admin_unavailable', 503);
  switch (input.action) {
    case 'admin-login': return adminLogin(db, request, input, key, now);
    case 'admin-begin-recovery': return beginRecovery(db, request, input, key, now);
    case 'admin-finish-recovery': return finishRecovery(db, request, input, key, now);
    case 'admin-begin-setup':
    case 'admin-finish-setup': {
      if (!(await canConfigureAdmin(db, identity, key))) return error('forbidden', 403);
      if (input.action === 'admin-finish-setup') return finishSetup(db, request, input, identity, key, now);
      const email = emailValue(input.email);
      if (!validEmail(email)) return error('invalid_fields', 400);
      return prepareAuthenticator(key, 'setup', { email, actor: identity.id }, now);
    }
    default: return error('invalid_fields', 400);
  }
}
