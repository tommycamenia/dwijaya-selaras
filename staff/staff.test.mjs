import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { dashboardIdentity, seconds } from './auth.mjs';
import { totp } from './admin-crypto.mjs';
import { handleStaff } from './http.mjs';
import { handleMaterialHandling } from '../ops/http.mjs';
import { createRequest, listRequests, updateRequest, archiveRequest } from '../sales/service.mjs';

const base = 'https://staff.example.test';
const ownerHeaders = { 'oai-authenticated-user-id': 'owner-test', 'oai-authenticated-user-email': 'tommy@camenia.com' };
const temporary = 'Sementara-lokal-15!';
const replacement = 'Rahasia-pengganti-26!';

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

test('standalone Super Admin requires a fresh authenticator code and supports recovery and logout', async t => {
  const db = dbFixture(t);
  const key = 'ab'.repeat(32);
  const email = 'admin@example.test';
  const password = 'Admin-fixture-first!';
  const nextPassword = 'Admin-fixture-next!';
  let now = seconds();
  const send = (body, headers = {}) => handleStaff(new Request(base + '/api/staff', {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }), db, now, key);
  const get = (view, headers = {}) => handleStaff(new Request(base + '/api/staff' + view, { headers }), db, now, key);
  const cookie = response => ({ cookie: response.headers.get('set-cookie').split(';')[0] });
  function code(seed) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const bits = [...seed].map(letter => alphabet.indexOf(letter).toString(2).padStart(5, '0')).join('');
    const secret = Buffer.from(bits.match(/.{8}/g).map(byte => Number.parseInt(byte, 2))).toString('hex');
    return totp(secret, Math.floor(now / 30));
  }
  assert.equal(totp(Buffer.from('12345678901234567890').toString('hex'), 1), '287082');
  assert.equal((await send({ action: 'admin-begin-setup', email })).status, 403);
  assert.equal((await send({ action: 'create', name: 'Uji Staf', email: 'staff@example.test', password: temporary,
    assignments: [{ role: 'sales', division: 'material-handling' }] }, ownerHeaders)).status, 201);
  const staff = cookie(await send({ action: 'login', email: 'staff@example.test', password: temporary }));
  assert.equal((await send({ action: 'admin-begin-setup', email }, { ...ownerHeaders, ...staff })).status, 403);
  assert.equal((await get('?view=accounts', staff)).status, 403);
  assert.equal((await (await get('', ownerHeaders)).json()).adminSetup, true);
  const initial = await (await send({ action: 'admin-begin-setup', email }, ownerHeaders)).json();
  assert.equal(initial.codes.length, 8);
  assert.equal((await send({ action: 'admin-finish-setup', ticket: initial.ticket, password,
    code: code(initial.seed) }, { ...ownerHeaders, 'oai-authenticated-user-id': 'wrong-owner' })).status, 400);
  const activate = { action: 'admin-finish-setup', ticket: initial.ticket, password, code: code(initial.seed) };
  assert.equal((await send(activate, ownerHeaders)).status, 201);
  assert.equal((await send(activate, ownerHeaders)).status, 403);
  assert.equal((await (await get('', ownerHeaders)).json()).adminSetup, false);
  const login = (pwd, value) => send({ action: 'admin-login', email, password: pwd, code: value });
  assert.equal((await login(password, code(initial.seed))).status, 401);
  now += 30;
  assert.equal((await login(password)).status, 401);
  const codeOnce = code(initial.seed);
  const contenders = await Promise.all([login(password, codeOnce), login(password, codeOnce)]);
  assert.deepEqual(contenders.map(response => response.status).sort(), [200, 401]);
  const admin = cookie(contenders.find(response => response.status === 200));
  const permissions = await (await get('', admin)).json();
  assert.equal(permissions.superAdmin, true);
  assert.equal(permissions.owner, false);
  assert.equal(permissions.sales, true);
  assert.equal(permissions.materialHandling, true);
  assert.equal((await get('?view=accounts', admin)).status, 200);
  assert.equal((await send({ action: 'admin-begin-recovery', email, password, recoveryCode: '0'.repeat(24) })).status, 401);
  now += 900;
  const recoveryInput = { action: 'admin-begin-recovery', email, password, recoveryCode: initial.codes[0] };
  const recovered = await (await send(recoveryInput)).json();
  assert.equal(recovered.codes.length, 8);
  const recover = { action: 'admin-finish-recovery', ticket: recovered.ticket, password: nextPassword, code: code(recovered.seed) };
  assert.equal((await send({ ...recover, code: 'invalid' })).status, 400);
  assert.equal((await send(recover)).status, 200);
  assert.equal((await send(recover)).status, 401);
  assert.equal((await get('?view=accounts', admin)).status, 403);
  now += 30;
  assert.equal((await send({ ...recoveryInput, password: nextPassword })).status, 401);
  assert.equal((await login(password, code(recovered.seed))).status, 401);
  const afterRecovery = cookie(await login(nextPassword, code(recovered.seed)));
  assert.equal((await get('?view=accounts', afterRecovery)).status, 200);
  const logout = await send({ action: 'logout' }, afterRecovery);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await get('?view=accounts', afterRecovery)).status, 403);
  assert.equal((await db.prepare('SELECT event FROM super_admin_audit').all()).results.length, 2);
});

test('owner provisions staff and the same staff session enforces password change, role, and division', async t => {
  const db = dbFixture(t);
  const send = (body, headers = {}, origin = base) => handleStaff(new Request(base + '/api/staff', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }), db);
  const get = (query, headers = {}) => handleStaff(new Request(base + '/api/staff' + query, { headers }), db);
  const ownerCreate = (email, assignments) => send({
    action: 'create', name: 'Nama Sama', email, password: temporary, assignments,
  }, ownerHeaders);
  const login = (email, password = temporary) => send({ action: 'login', email, password });
  const cookie = response => ({ cookie: response.headers.get('set-cookie').split(';')[0] });
  const mhSales = { role: 'sales', division: 'material-handling' };
  const waterSales = { role: 'sales', division: 'water-technology' };
  const waterWarehouse = { role: 'warehouse', division: 'water-technology' };
  assert.equal((await send({ action: 'create' })).status, 403);
  assert.equal((await send({ action: 'create' }, ownerHeaders, 'https://other.example')).status, 403);
  assert.equal((await ownerCreate('tommy@camenia.com', [mhSales])).status, 400);
  const created = await ownerCreate('Sales1@example.test', [mhSales, waterWarehouse]);
  assert.equal(created.status, 201, await created.clone().text());
  const { id } = await created.json();
  assert.equal((await ownerCreate('sales1@example.test', [mhSales])).status, 409);
  assert.equal((await ownerCreate('sales2@example.test', [waterSales])).status, 201);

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
  assert.equal((await get('?view=accounts', { ...before, ...ownerHeaders })).status, 403);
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
    assignments: [{ role: 'warehouse', division: 'material-handling' }] }, ownerHeaders)).status, 200);
  assert.equal((await identity(after)).id, id);
  assert.equal((await identity(after)).fullName, 'Nama Diperbaiki');
  assert.deepEqual(await listRequests(db, await identity(after)), { error: 'forbidden' });
  assert.equal((await ops(after, 'item')).status, 201);
  assert.equal((await send({ action: 'reset', id, password: temporary }, ownerHeaders)).status, 200);
  assert.equal(await identity(after), null);
  const resetLogin = await login('sales1@example.test');
  assert.equal((await resetLogin.json()).mustChange, true);
  assert.equal((await send({ action: 'edit', id, name: 'Nama Diperbaiki', active: false,
    assignments: [mhSales] }, ownerHeaders)).status, 200);
  assert.equal(await identity(cookie(resetLogin)), null);
  const list = await (await get('?view=accounts', ownerHeaders)).json();
  assert.equal(list.accounts.length, 2);
  assert.equal(JSON.stringify(list).includes('password_hash'), false);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM staff_audit').all()).results[0].n, 7);
});
