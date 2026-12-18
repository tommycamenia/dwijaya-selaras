import { divisions, hasAdminAccess, managedDivisions, roles, canSell, materialPermissions } from './access.mjs';
import { handleAdminAction } from './admin.mjs';
import { dashboardIdentity, digest, endStaffSession, hashPassword, newToken, one, passwordValid, permitLogin, readToken,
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
const assignmentWrites = (db, id, entries, guard, params) => entries.map(entry =>
  db.prepare(`INSERT INTO staff_assignments(staff_id,role,division) SELECT ?,?,? WHERE ${guard}`)
    .bind(id, entry.role, entry.division, ...params));
const metadata = identity => ({
  name: identity.fullName, email: identity.email, mustChange: Boolean(identity.mustChange),
  assignments: identity.assignments ?? [], superAdmin: hasAdminAccess(identity),
  managedDivisions: managedDivisions(identity),
  sales: canSell(identity), materialHandling: Boolean(materialPermissions(identity)),
});

function delegation(request, actor, now) {
  const scope = `SELECT a.division FROM staff_assignments a JOIN staff_users u ON u.id=a.staff_id
    JOIN staff_sessions s ON s.staff_id=u.id AND s.password_version=u.password_version
    WHERE a.role='division-admin' AND u.id=? AND s.token_hash=? AND s.expires_at>? AND u.active=1 AND u.must_change=0`;
  const params = [actor.id, digest(readToken(request)), now];
  return {
    scope, params,
    target: alias => `EXISTS (SELECT 1 FROM staff_assignments WHERE staff_id=${alias}.id)
      AND NOT EXISTS (SELECT 1 FROM staff_assignments WHERE staff_id=${alias}.id
        AND (role='division-admin' OR division NOT IN (${scope})))`,
    proposed: `NOT EXISTS (SELECT 1 FROM json_each(?) WHERE value NOT IN (${scope}))`,
  };
}

async function createStaff(db, actor, input, now, delegated) {
  const name = nameValue(input.name);
  const email = normalizeEmail(input.email);
  const { password, assignments } = input;
  if (!name || !emailValid(email) || !passwordValid(password) || !validAssignments(assignments)) return failure('invalid_fields', 400);
  if (delegated && assignments.some(entry => entry.role === 'division-admin')) return failure('forbidden', 403);

  const id = crypto.randomUUID();
  const hash = await hashPassword(password);
  const guard = 'EXISTS (SELECT 1 FROM staff_users WHERE id=?)';
  const proposed = delegated ? [JSON.stringify(assignments.map(entry => entry.division)), ...delegated.params] : [];
  try {
    const [created] = await db.batch([
      db.prepare(`INSERT INTO staff_users(id,name,email,password_hash,temporary_until,created_at)
        SELECT ?,?,?,?,?,? WHERE ${delegated?.proposed ?? '1'}`)
        .bind(id, name, email, hash, now + temporaryLifetime, now, ...proposed),
      ...assignmentWrites(db, id, assignments, guard, [id]),
      db.prepare(`INSERT INTO staff_audit(id,actor,staff_id,event,created_at)
        SELECT ?,?,?,'staff.created',? WHERE ${guard}`).bind(crypto.randomUUID(), actor.id, id, now, id),
    ]);
    return created.meta.changes ? json({ id }, 201) : failure('forbidden', 403);
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) {
      return delegated ? failure('invalid_fields', 400) : failure('email_exists', 409);
    }
    throw error;
  }
}

async function manageStaff(db, actor, input, now, delegated) {
  const { id, action, assignments } = input;
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) return failure('invalid_fields', 400);
  const edit = action === 'edit';
  const name = nameValue(input.name);
  if (edit && (!name || !validAssignments(assignments) || typeof input.active !== 'boolean')) return failure('invalid_fields', 400);
  if (edit && delegated && assignments.some(entry => entry.role === 'division-admin')) return failure('forbidden', 403);
  if (!edit && !passwordValid(input.password)) return failure('invalid_password', 400);
  const hash = edit ? null : await hashPassword(input.password);
  const eventId = crypto.randomUUID();
  const guard = 'EXISTS (SELECT 1 FROM staff_audit WHERE id=?)';
  const conditions = delegated ? [
    delegated.target('u'),
    ...(edit ? [delegated.proposed] : []),
  ] : ['1'];
  const params = delegated ? [
    ...delegated.params,
    ...(edit ? [JSON.stringify(assignments.map(entry => entry.division)), ...delegated.params] : []),
  ] : [];
  // The audit row authorizes subsequent statements in the same D1 transaction.
  const [recorded] = await db.batch([
    db.prepare(`INSERT INTO staff_audit(id,actor,staff_id,event,created_at)
      SELECT ?,?,u.id,?,? FROM staff_users u WHERE u.id=? AND ${conditions.join(' AND ')}`)
      .bind(eventId, actor.id, edit ? 'staff.updated' : 'staff.password_reset', now, id, ...params),
    ...(edit ? [
      db.prepare(`UPDATE staff_users SET name=?,active=? WHERE id=? AND ${guard}`).bind(name, Number(input.active), id, eventId),
      db.prepare(`DELETE FROM staff_assignments WHERE staff_id=? AND ${guard}`).bind(id, eventId),
      ...assignmentWrites(db, id, assignments, guard, [eventId]),
    ] : [db.prepare(`UPDATE staff_users SET password_hash=?,must_change=1,password_version=password_version+1,temporary_until=?
        WHERE id=? AND ${guard}`).bind(hash, now + temporaryLifetime, id, eventId)]),
    ...(!edit || !input.active ? [db.prepare(`DELETE FROM staff_sessions WHERE staff_id=? AND ${guard}`).bind(id, eventId)] : []),
  ]);
  return recorded.meta.changes ? json({ ok: true }) : delegated ? failure('forbidden', 403) : failure('not_found', 404);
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
    const delegated = hasAdminAccess(identity) ? null : delegation(request, identity, now);
    if (delegated && !managedDivisions(identity).length) return failure('forbidden', 403);
    const staff = await db.prepare(`SELECT u.id,u.name,u.email,u.active,u.must_change,u.temporary_until,
      (SELECT json_group_array(json_object('role',role,'division',division)) FROM staff_assignments a WHERE a.staff_id=u.id) assignments
      FROM staff_users u WHERE ${delegated?.target('u') ?? '1'} ORDER BY u.name,u.email`)
      .bind(...(delegated?.params ?? [])).all();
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
    return json({ ok: true }, 200, { 'set-cookie': await endStaffSession(request, db) });
  }
  if (typeof input.action === 'string' && input.action.startsWith('admin-')) {
    return handleAdminAction(db, request, input, now);
  }
  const actor = await dashboardIdentity(request, db);
  const delegated = hasAdminAccess(actor) ? null : managedDivisions(actor).length ? delegation(request, actor, now) : null;
  if (!hasAdminAccess(actor) && !delegated) return failure('forbidden', 403);
  if (input.action === 'create') return createStaff(db, actor, input, now, delegated);
  if (input.action === 'edit' || input.action === 'reset') return manageStaff(db, actor, input, now, delegated);
  return failure('invalid_fields', 400);
}
