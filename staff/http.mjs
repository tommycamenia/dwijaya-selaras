import { divisions, isOwner, roles, canSell, materialPermissions } from './access.mjs';
import { dashboardIdentity, digest, hashPassword, newToken, one, passwordValid, readToken,
  seconds, sessionCookie, sessionLifetime, staffIdentity, temporaryLifetime, verifyPassword } from './auth.mjs';

const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', ...headers },
});
const failure = (error, status) => json({ error }, status);
const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const emailValid = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const nameValue = value => typeof value === 'string' && value.trim().length <= 120 ? value.trim() : '';
const validAssignments = entries => Array.isArray(entries) && entries.length >= 1 && entries.length <= 15 &&
  entries.every(entry => entry && roles.includes(entry.role) && divisions.includes(entry.division)) &&
  new Set(entries.map(entry => entry.role + ':' + entry.division)).size === entries.length;
const assignmentWrites = (db, id, entries) => entries.map(entry =>
  db.prepare('INSERT INTO staff_assignments(staff_id,role,division) VALUES (?,?,?)').bind(id, entry.role, entry.division));
const audit = (db, actor, id, event, now) =>
  db.prepare('INSERT INTO staff_audit(id,actor,staff_id,event,created_at) VALUES (?,?,?,?,?)')
    .bind(crypto.randomUUID(), actor.id, id, event, now);
const metadata = identity => ({
  name: identity.fullName, email: identity.email, mustChange: Boolean(identity.mustChange),
  assignments: identity.assignments ?? [], owner: isOwner(identity),
  sales: canSell(identity), materialHandling: Boolean(materialPermissions(identity)),
});

async function createStaff(db, actor, input, now) {
  const name = nameValue(input.name);
  const email = normalizeEmail(input.email);
  const { password, assignments } = input;
  if (!name || !emailValid(email) || isOwner({ id: 'reserved', email }) ||
      !passwordValid(password) || !validAssignments(assignments)) return failure('invalid_fields', 400);

  const id = crypto.randomUUID();
  const hash = await hashPassword(password);
  try {
    await db.batch([
      db.prepare('INSERT INTO staff_users(id,name,email,password_hash,temporary_until,created_at) VALUES (?,?,?,?,?,?)')
        .bind(id, name, email, hash, now + temporaryLifetime, now),
      ...assignmentWrites(db, id, assignments),
      audit(db, actor, id, 'staff.created', now),
    ]);
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) return failure('email_exists', 409);
    throw error;
  }
  return json({ id }, 201);
}

async function manageStaff(db, actor, input, now) {
  const { id, action } = input;
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) return failure('invalid_fields', 400);
  const account = await one(db.prepare('SELECT id FROM staff_users WHERE id=?').bind(id));
  if (!account) return failure('not_found', 404);
  if (action === 'edit') {
    const name = nameValue(input.name);
    if (!name || !validAssignments(input.assignments) || typeof input.active !== 'boolean') return failure('invalid_fields', 400);
    await db.batch([
      db.prepare('UPDATE staff_users SET name=?,active=? WHERE id=?').bind(name, Number(input.active), id),
      db.prepare('DELETE FROM staff_assignments WHERE staff_id=?').bind(id),
      ...assignmentWrites(db, id, input.assignments),
      ...(!input.active ? [db.prepare('DELETE FROM staff_sessions WHERE staff_id=?').bind(id)] : []),
      audit(db, actor, id, 'staff.updated', now),
    ]);
  } else {
    if (!passwordValid(input.password)) return failure('invalid_password', 400);
    const hash = await hashPassword(input.password);
    await db.batch([
      db.prepare(`UPDATE staff_users SET password_hash=?,must_change=1,password_version=password_version+1,temporary_until=?
        WHERE id=?`).bind(hash, now + temporaryLifetime, id),
      db.prepare('DELETE FROM staff_sessions WHERE staff_id=?').bind(id),
      audit(db, actor, id, 'staff.password_reset', now),
    ]);
  }
  return json({ ok: true });
}

async function permitLogin(db, request, email, now) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const count = scope => db.prepare(`INSERT INTO staff_login_limits(bucket,expires_at,attempts) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts`)
    .bind(digest(scope + ':' + Math.floor(now / 900)), (Math.floor(now / 900) + 1) * 900);
  const [, device, account] = await db.batch([
    db.prepare('DELETE FROM staff_login_limits WHERE expires_at<=?').bind(now), count('ip:' + ip), count('email:' + email),
  ]);
  return device.results[0].attempts <= 60 && account.results[0].attempts <= 10;
}

async function login(db, request, input, now) {
  const email = normalizeEmail(input.email);
  const password = input.password;
  if (!emailValid(email) || !passwordValid(password)) return failure('invalid_login', 401);
  if (!(await permitLogin(db, request, email, now))) return failure('too_many_attempts', 429);
  const account = await one(db.prepare('SELECT * FROM staff_users WHERE email=?').bind(email));
  if (!(await verifyPassword(password, account?.password_hash)) || !account.active ||
      (account.must_change && account.temporary_until <= now)) return failure('invalid_login', 401);

  const token = newToken();
  const age = account.must_change ? Math.min(900, account.temporary_until - now) : sessionLifetime;
  const [, result] = await db.batch([
    db.prepare('DELETE FROM staff_sessions WHERE expires_at<=? OR token_hash=?').bind(now, digest(readToken(request) ?? '')),
    db.prepare(`INSERT INTO staff_sessions(token_hash,staff_id,password_version,expires_at)
      SELECT ?,id,password_version,? FROM staff_users WHERE id=? AND password_version=? AND active=1`)
      .bind(digest(token), now + age, account.id, account.password_version),
  ]);
  if (!result.meta.changes) return failure('invalid_login', 401);
  return json({ mustChange: Boolean(account.must_change) }, 200, { 'set-cookie': sessionCookie(token, age) });
}

async function replaceTemporaryPassword(db, request, input, now) {
  const identity = await staffIdentity(request, db, now);
  if (!identity?.mustChange) return failure('forbidden', 403);
  if (!passwordValid(input.password) || !passwordValid(input.currentPassword) || input.password === input.currentPassword) {
    return failure('invalid_password', 400);
  }
  if (!(await permitLogin(db, request, identity.email, now))) return failure('too_many_attempts', 429);
  const account = await one(db.prepare('SELECT password_hash FROM staff_users WHERE id=?').bind(identity.id));
  if (!(await verifyPassword(input.currentPassword, account?.password_hash))) return failure('invalid_login', 401);
  const hash = await hashPassword(input.password);
  const token = newToken();
  const updated = await db.batch([
    db.prepare(`UPDATE staff_users SET password_hash=?, must_change=0, password_version=password_version+1
      WHERE id=? AND active=1 AND must_change=1 AND password_version=? AND temporary_until>?`)
      .bind(hash, identity.id, identity.version, now),
    db.prepare(`DELETE FROM staff_sessions WHERE staff_id=? AND EXISTS (
      SELECT 1 FROM staff_users WHERE id=? AND password_hash=?)`).bind(identity.id, identity.id, hash),
    db.prepare(`INSERT INTO staff_sessions(token_hash,staff_id,password_version,expires_at)
      SELECT ?,id,password_version,? FROM staff_users WHERE id=? AND password_hash=? AND active=1`)
      .bind(digest(token), now + sessionLifetime, identity.id, hash),
    db.prepare(`INSERT INTO staff_audit(id,actor,staff_id,event,created_at)
      SELECT ?,id,id,'staff.activated',? FROM staff_users WHERE id=? AND password_hash=?`)
      .bind(crypto.randomUUID(), now, identity.id, hash),
  ]);
  if (!updated[0].meta.changes) return failure('forbidden', 403);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token) });
}

async function readInput(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let data = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8192) { await reader.cancel(); return null; }
    data += decoder.decode(value, { stream: true });
  }
  try {
    const value = JSON.parse(data + decoder.decode());
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

export async function handleStaff(request, db, now = seconds()) {
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const identity = await dashboardIdentity(request, db);
    if (!identity) return failure('forbidden', 403);
    if (url.searchParams.get('view') !== 'accounts') return json(metadata(identity));
    if (!isOwner(identity)) return failure('forbidden', 403);
    const staff = await db.prepare(`SELECT u.id,u.name,u.email,u.active,u.must_change,u.temporary_until,
      (SELECT json_group_array(json_object('role',role,'division',division)) FROM staff_assignments a WHERE a.staff_id=u.id) assignments
      FROM staff_users u ORDER BY u.name,u.email`).all();
    return json({ accounts: staff.results.map(row => ({ ...row, assignments: JSON.parse(row.assignments) })) });
  }
  if (request.method !== 'POST') return failure('method_not_allowed', 405);
  if (request.headers.get('origin') !== url.origin) return failure('forbidden', 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return failure('invalid_content_type', 415);
  const input = await readInput(request);
  if (!input) return failure('invalid_fields', 400);
  if (input.action === 'login') return login(db, request, input, now);
  if (input.action === 'change-password') return replaceTemporaryPassword(db, request, input, now);
  if (input.action === 'logout') {
    const token = readToken(request);
    if (token) await db.prepare('DELETE FROM staff_sessions WHERE token_hash=?').bind(digest(token)).run();
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
  }
  const actor = await dashboardIdentity(request, db);
  if (!isOwner(actor)) return failure('forbidden', 403);
  if (input.action === 'create') return createStaff(db, actor, input, now);
  if (input.action === 'edit' || input.action === 'reset') return manageStaff(db, actor, input, now);
  return failure('invalid_fields', 400);
}
