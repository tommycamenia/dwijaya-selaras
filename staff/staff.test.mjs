import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { dashboardIdentity, digest, hashPassword, seconds } from './auth.mjs';
import { handleStaff } from './http.mjs';
import { adminPortal, portalHome, portalResponse, staffPortal } from './session-controls.mjs';
import { handleMaterialHandling } from '../ops/http.mjs';
import { createRequest, listRequests, updateRequest, archiveRequest } from '../sales/service.mjs';

const base = 'https://staff.example.test';
const legacyOwnerHeaders = { 'oai-authenticated-user-id': 'owner-test', 'oai-authenticated-user-email': 'tommy@camenia.com' };
const temporary = 'Sementara-lokal-15!';
const replacement = 'Rahasia-pengganti-26!';

test('staff and Super Admin sessions go to their own portals', async () => {
  const staff = { kind: 'staff', mustChange: true };
  const admin = { kind: 'super-admin' };
  const markup = '<main><!-- session-control --></main>';
  for (const [identity, home, other] of [[staff, staffPortal, adminPortal], [admin, adminPortal, staffPortal]]) {
    assert.equal(portalHome(identity), home);
    const response = portalResponse(markup, identity, home);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /action="\/internal\/staff\/logout"/);
    const redirected = portalResponse(markup, identity, other);
    assert.equal(redirected.status, 302);
    assert.equal(redirected.headers.get('location'), home);
    assert.match(redirected.headers.get('cache-control'), /no-store/);
  }
  for (const path of [staffPortal, adminPortal]) {
    const page = portalResponse(markup, null, path);
    assert.equal(page.status, 200);
    assert.doesNotMatch(await page.text(), /Keluar/);
  }
});

function dbFixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const folder = new URL('../drizzle/', import.meta.url);
  for (const file of readdirSync(folder).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(file, folder), 'utf8'));
  }
  const wrap = (statement, params = []) => ({
    bind: (...args) => wrap(statement, args),
    all: async () => ({ results: statement.all(...params) }),
    run: async () => ({ meta: { changes: Number(statement.run(...params).changes) } }),
    execute: () => statement.columns().length
      ? { results: statement.all(...params) }
      : { results: [], meta: { changes: Number(statement.run(...params).changes) } },
  });
  return {
    prepare: sql => wrap(sqlite.prepare(sql)),
    batch: async commands => {
      sqlite.exec('BEGIN');
      try {
        const results = commands.map(cmd => cmd.execute());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
}

const adminEmail = 'admin@example.test';
const adminPassword = 'Admin-fixture-first!';
const initialCodes = ['111111-222222-333333-444444', 'aaaaaa-bbbbbb-cccccc-dddddd'];
const session = response => ({ cookie: response.headers.get('set-cookie').split(';')[0] });

async function seedAdmin(db) {
  await db.prepare(`INSERT INTO super_admin(id,email,password_hash,authenticator,recovery_hashes,last_step)
    VALUES (1,?,?,'legacy-encrypted-value',?,42)`)
    .bind(adminEmail, await hashPassword(adminPassword),
      JSON.stringify(initialCodes.map(code => digest(code.replaceAll('-', ''))))).run();
}

test('ChatGPT identity is denied and existing Super Admin can log in, recover, and log out', async t => {
  const db = dbFixture(t);
  await seedAdmin(db);
  const email = adminEmail;
  const password = adminPassword;
  const codes = initialCodes;
  const nextPassword = 'Admin-fixture-next!';
  let now = seconds();
  const send = (action, data, headers = {}) => handleStaff(new Request(base + '/api/staff', {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ action, ...data }),
  }), db, now);
  const get = (view, headers = {}) => handleStaff(new Request(base + '/api/staff' + view, { headers }), db, now);

  assert.equal((await get('', legacyOwnerHeaders)).status, 403);
  assert.equal((await get('?view=accounts', legacyOwnerHeaders)).status, 403);
  assert.equal((await send('create', { name: 'Ditolak' }, legacyOwnerHeaders)).status, 403);
  assert.equal((await send('admin-setup', { email, password }, legacyOwnerHeaders)).status, 400);
  assert.equal(await dashboardIdentity(new Request(base, { headers: legacyOwnerHeaders }), db), null);
  assert.equal((await send('login', { email, password })).status, 401);
  assert.equal((await send('admin-login', { email, password: nextPassword })).status, 401);
  const signedIn = await send('admin-login', { email: email.toUpperCase(), password });
  assert.equal(signedIn.status, 200, await signedIn.clone().text());
  assert.match(signedIn.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const admin = session(signedIn);
  const permissions = await (await get('', admin)).json();
  assert.equal(permissions.superAdmin, true);
  assert.equal(permissions.sales, true);
  assert.equal(permissions.materialHandling, true);
  assert.equal((await get('?view=accounts', admin)).status, 200);

  assert.equal((await send('admin-recover', { email, password: nextPassword, recoveryCode: '0'.repeat(24) })).status, 401);
  assert.equal((await send('admin-recover', { email, password, recoveryCode: codes[0] })).status, 400);
  const attempts = await Promise.all([
    send('admin-recover', { email, password: nextPassword, recoveryCode: codes[0] }),
    send('admin-recover', { email, password: nextPassword, recoveryCode: codes[0] }),
  ]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 401]);
  const { codes: newCodes } = await attempts.find(response => response.ok).json();
  assert.equal(newCodes.length, 8);
  assert.equal((await get('?view=accounts', admin)).status, 403);
  assert.equal((await send('admin-recover', { email, password, recoveryCode: codes[1] })).status, 401);
  assert.equal((await send('admin-login', { email, password })).status, 401);

  now += 900;
  const afterRecovery = session(await send('admin-login', { email, password: nextPassword }));
  assert.equal((await get('?view=accounts', afterRecovery)).status, 200);
  const logout = await send('logout', {}, afterRecovery);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await get('?view=accounts', afterRecovery)).status, 403);
  assert.equal((await db.prepare('SELECT event FROM super_admin_audit').all()).results.length, 1);

  for (let i = 0; i < 9; i++) {
    assert.equal((await send('admin-login', { email, password })).status, 401);
  }
  assert.equal((await send('admin-login', { email, password: nextPassword })).status, 429);
});

test('Super Admin provisions staff and the same staff session enforces password change, role, and division', async t => {
  const db = dbFixture(t);
  await seedAdmin(db);
  const send = (body, headers = {}, origin = base) => handleStaff(new Request(base + '/api/staff', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }), db);
  const get = (query, headers = {}) => handleStaff(new Request(base + '/api/staff' + query, { headers }), db);
  const adminHeaders = session(await send({ action: 'admin-login', email: adminEmail, password: adminPassword }));
  const adminCreate = (email, assignments) => send({
    action: 'create', name: 'Nama Sama', email, password: temporary, assignments,
  }, adminHeaders);
  const login = (email, password = temporary) => send({ action: 'login', email, password });
  const cookie = response => ({ cookie: response.headers.get('set-cookie').split(';')[0] });
  const mhSales = { role: 'sales', division: 'material-handling' };
  const waterSales = { role: 'sales', division: 'water-technology' };
  const waterWarehouse = { role: 'warehouse', division: 'water-technology' };
  assert.equal((await send({ action: 'create' })).status, 403);
  assert.equal((await send({ action: 'create' }, adminHeaders, 'https://other.example')).status, 403);
  const created = await adminCreate('Sales1@example.test', [mhSales, waterWarehouse]);
  assert.equal(created.status, 201, await created.clone().text());
  const { id } = await created.json();
  assert.equal((await adminCreate('sales1@example.test', [mhSales])).status, 409);
  assert.equal((await adminCreate('sales2@example.test', [waterSales])).status, 201);

  const first = await login('sales1@example.test');
  assert.equal(first.status, 200);
  assert.equal((await first.json()).mustChange, true);
  assert.match(first.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const before = cookie(first);
  const identity = (headers) => dashboardIdentity(new Request(base, { headers }), db);
  const ops = async (headers, kind) => handleMaterialHandling(new Request(base + '/api/material-handling', kind ? {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json' },
    body: JSON.stringify({ id: crypto.randomUUID(), kind, target: 'CHECK-1', data: { name: 'Check', minimum: 0 } }),
  } : {}), db, await identity(headers));
  assert.deepEqual(await listRequests(db, await identity(before)), { error: 'forbidden' });
  assert.equal((await ops(before)).status, 403);
  assert.equal((await get('?view=accounts', { ...before, ...legacyOwnerHeaders })).status, 403);
  assert.equal((await send({ action: 'change-password', currentPassword: temporary, password: temporary }, before)).status, 400);
  const changed = await send({ action: 'change-password', currentPassword: temporary, password: replacement }, before);
  assert.equal(changed.status, 200, await changed.clone().text());
  const after = cookie(changed);
  assert.equal(await identity(before), null);
  assert.equal((await login('sales1@example.test')).status, 401);
  const sales = await identity(after);
  assert.equal(sales.fullName, 'Nama Sama');
  assert.equal(sales.mustChange, false);

  const input = topic => ({ name: 'Uji', email: 'contact@example.test', topic, message: 'Permintaan uji' });
  const mh = await createRequest(db, input('material-handling'));
  const water = await createRequest(db, input('water-technology'));
  assert.deepEqual((await listRequests(db, sales)).requests.map(row => row.id), [mh.id]);
  assert.equal((await updateRequest(db, sales, water.id, { status: 'processing', assignee: '', follow_up: '' })).error, 'not_found');
  assert.equal((await archiveRequest(db, sales, water.id)).error, 'not_found');
  const mhResponse = await ops(after);
  assert.equal(mhResponse.status, 200);
  const mhData = await mhResponse.json();
  assert.ok(Array.isArray(mhData.items));
  assert.equal(mhData.invoices, undefined);
  assert.equal(mhData.report, undefined);
  assert.equal((await ops(after, 'item')).status, 403);

  const second = await login('sales2@example.test');
  const secondChanged = await send({ action: 'change-password', currentPassword: temporary, password: replacement }, cookie(second));
  const waterIdentity = await identity(cookie(secondChanged));
  assert.deepEqual((await listRequests(db, waterIdentity)).requests.map(row => row.id), [water.id]);
  assert.equal((await ops(cookie(secondChanged))).status, 403);

  assert.equal((await send({ action: 'edit', id, name: 'Nama Diperbaiki', active: true,
    assignments: [{ role: 'warehouse', division: 'material-handling' }] }, adminHeaders)).status, 200);
  assert.equal((await identity(after)).id, id);
  assert.equal((await identity(after)).fullName, 'Nama Diperbaiki');
  assert.deepEqual(await listRequests(db, await identity(after)), { error: 'forbidden' });
  assert.equal((await ops(after, 'item')).status, 201);
  assert.equal((await send({ action: 'reset', id, password: temporary }, adminHeaders)).status, 200);
  assert.equal(await identity(after), null);
  const resetLogin = await login('sales1@example.test');
  assert.equal((await resetLogin.json()).mustChange, true);
  assert.equal((await send({ action: 'edit', id, name: 'Nama Diperbaiki', active: false,
    assignments: [mhSales] }, adminHeaders)).status, 200);
  assert.equal(await identity(cookie(resetLogin)), null);
  const list = await (await get('?view=accounts', adminHeaders)).json();
  assert.equal(list.accounts.length, 2);
  assert.equal(JSON.stringify(list).includes('password_hash'), false);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM staff_audit').all()).results[0].n, 7);
});

test('division admins manage only operational staff wholly within their divisions and writes are audited', async t => {
  const db = dbFixture(t);
  await seedAdmin(db);
  const send = (body, headers = {}) => handleStaff(new Request(base + '/api/staff', {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }), db);
  const accounts = headers => handleStaff(new Request(base + '/api/staff?view=accounts', { headers }), db);
  const admin = session(await send({ action: 'admin-login', email: adminEmail, password: adminPassword }));
  const mh = 'material-handling';
  const water = 'water-technology';
  const mhSales = { role: 'sales', division: mh };
  const waterSales = { role: 'sales', division: water };
  const delegatedRole = { role: 'division-admin', division: mh };
  const create = (email, assignments, headers = admin) => send({
    action: 'create', name: 'Uji', email, password: temporary, assignments,
  }, headers);
  const make = async (email, assignments) => {
    const response = await create(email, assignments);
    assert.equal(response.status, 201);
    return (await response.json()).id;
  };
  const email = 'division-admin@example.test';
  const manager = await make(email, [delegatedRole]);
  const peer = await make('peer@example.test', [delegatedRole, mhSales]);
  const mixed = await make('mixed@example.test', [mhSales, waterSales]);
  const external = await make('external@example.test', [waterSales]);
  const local = await make('local@example.test', [mhSales]);

  const provisioned = session(await send({ action: 'login', email, password: temporary }));
  assert.equal((await accounts(provisioned)).status, 403);
  const delegated = session(await send({ action: 'change-password', currentPassword: temporary, password: replacement }, provisioned));
  const response = await accounts(delegated);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).accounts.map(account => account.id), [local]);
  const identity = await dashboardIdentity(new Request(base, { headers: delegated }), db);
  assert.deepEqual(await listRequests(db, identity), { error: 'forbidden' });
  assert.equal((await handleMaterialHandling(new Request(base), db, identity)).status, 403);

  assert.equal((await create('cross@example.test', [waterSales], delegated)).status, 403);
  assert.equal((await create('privileged@example.test', [delegatedRole], delegated)).status, 403);
  const created = await create('scoped@example.test', [mhSales], delegated);
  assert.equal(created.status, 201, await created.clone().text());
  const { id } = await created.json();
  const edit = (target, assignments, headers = delegated) =>
    send({ action: 'edit', id: target, name: 'Uji edit', active: true, assignments }, headers);
  const reset = target => send({ action: 'reset', id: target, password: temporary }, delegated);
  for (const target of [peer, mixed, external, manager]) {
    assert.equal((await edit(target, [mhSales])).status, 403);
    assert.equal((await reset(target)).status, 403);
  }
  assert.equal((await edit(id, [waterSales])).status, 403);
  assert.equal((await edit(id, [delegatedRole])).status, 403);
  assert.equal((await edit(id, [{ role: 'warehouse', division: mh }])).status, 200);
  assert.equal((await reset(id)).status, 200);
  const audit = await db.prepare('SELECT event, actor, staff_id FROM staff_audit WHERE actor=? AND staff_id=? ORDER BY rowid').bind(manager, id).all();
  assert.deepEqual(audit.results.map(entry => entry.event), ['staff.created', 'staff.updated', 'staff.password_reset']);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM staff_audit WHERE actor=? AND staff_id<>?").bind(manager, id).all()).results[0].n, 1);
  assert.equal((await edit(manager, [mhSales], admin)).status, 200);
  assert.equal((await accounts(delegated)).status, 403);
  assert.equal((await reset(id)).status, 403);
});

test('multiple Super Admin migration preserves the original account and session', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const folder = new URL('../drizzle/', import.meta.url);
    db.exec(readFileSync(new URL('0005_super_admin.sql', folder), 'utf8'));
    db.exec("INSERT INTO super_admin VALUES (1,'original@example.test','original-hash','','[]',3,-1,NULL)");
    db.exec("INSERT INTO super_admin_sessions VALUES ('existing-token',3,12345)");
    db.exec("INSERT INTO super_admin_audit VALUES ('audit','super_admin.activated',123)");
    db.exec(readFileSync(new URL('0007_multiple_super_admins.sql', folder), 'utf8'));
    assert.equal(db.prepare('SELECT email FROM super_admin WHERE id=1').get().email, 'original@example.test');
    assert.equal(db.prepare('SELECT admin_id FROM super_admin_sessions').get().admin_id, 1);
    assert.equal(db.prepare('SELECT event FROM super_admin_audit').get().event, 'super_admin.activated');
    assert.throws(() => db.exec("INSERT INTO super_admin(email,password_hash,authenticator,recovery_hashes,last_step) VALUES ('ORIGINAL@example.test','x','','[]',-1)"), /UNIQUE/);
  } finally {
    db.close();
  }
});

test('a Super Admin creates another admin whose recovery and logout are independent', async t => {
  const db = dbFixture(t);
  await seedAdmin(db);
  const email = 'second@example.test';
  const password = 'Second fixture password!';
  const nextPassword = 'Second replacement password!';
  const send = (action, data = {}, headers = {}) => handleStaff(new Request(base + '/api/staff', {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ action, ...data }),
  }), db);
  const lookup = headers => dashboardIdentity(new Request(base, { headers }), db);
  assert.equal((await send('admin-create', { email, password })).status, 403);
  const original = session(await send('admin-login', { email: adminEmail, password: adminPassword }));
  const staffEmail = 'ordinary@example.test';
  assert.equal((await send('create', { name: 'Staf', email: staffEmail, password: temporary,
    assignments: [{ role: 'division-admin', division: 'landscape' }] }, original)).status, 201);
  const provisional = session(await send('login', { email: staffEmail, password: temporary }));
  const staff = session(await send('change-password', { currentPassword: temporary, password: replacement }, provisional));
  assert.equal((await send('admin-create', { email, password }, staff)).status, 403);
  assert.equal((await send('admin-create', { email, password }, { ...original, origin: 'https://other.example' })).status, 403);

  const created = await send('admin-create', { email, password }, original);
  assert.equal(created.status, 201, await created.clone().text());
  const { codes } = await created.json();
  assert.equal(codes.length, 8);
  assert.equal((await send('admin-create', { email: email.toUpperCase(), password }, original)).status, 409);
  const second = session(await send('admin-login', { email, password }));
  assert.equal((await lookup(original)).id, 'super-admin');
  assert.equal((await lookup(second)).id, 'super-admin:2');
  assert.equal((await send('admin-recover', { email: adminEmail, password: nextPassword, recoveryCode: codes[0] })).status, 401);
  assert.equal((await send('admin-recover', { email, password: nextPassword, recoveryCode: codes[0] })).status, 200);
  assert.equal(await lookup(second), null);
  assert.equal((await lookup(original)).email, adminEmail);
  const recovered = session(await send('admin-login', { email, password: nextPassword }));
  assert.equal((await lookup(recovered)).email, email);
  assert.equal((await send('logout', {}, recovered)).status, 200);
  assert.equal(await lookup(recovered), null);
  assert.equal((await lookup(original)).email, adminEmail);
  const records = (await db.prepare('SELECT event,actor,admin_id FROM super_admin_audit ORDER BY rowid').all()).results;
  assert.deepEqual(records.map(row => [row.event, row.actor, row.admin_id]), [
    ['super_admin.created', 'super-admin', 2],
    ['super_admin.recovered', 'super-admin:2', 2],
  ]);
});
