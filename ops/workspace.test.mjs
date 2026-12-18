import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleMaterialHandling, materialHandlingPage } from './http.mjs';
import { createRequest, updateRequest } from '../sales/service.mjs';

const base = 'https://dwijaya-selaras.workspace-984389.chatgpt.site';
const owner = { id: 'super-admin', kind: 'super-admin', email: 'admin@example.test' };
const timestamp = '2026-12-31T18:05:00.000Z';

function fixture(t) {
  const sqlite = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true });
  t.after(() => sqlite.close());
  for (const file of ['0000_sales_requests', '0001_archived_requests', '0002_sales_workspace', '0003_material_handling',
    '0004_staff_accounts', '0006_division_admin', '0008_mh_projects_service']) {
    const sql = readFileSync(new URL('../drizzle/' + file + '.sql', import.meta.url), 'utf8');
    for (const statement of sql.split('--> statement-breakpoint')) sqlite.exec(statement);
  }
  const wrap = (sql, statement, params = []) => ({
    bind: (...next) => wrap(sql, statement, next),
    run: async () => ({ meta: { changes: Number(statement.run(...params).changes) } }),
    all: async () => ({ results: statement.all(...params) }),
    isQuery: /^SELECT/i.test(sql),
  });
  const db = {
    prepare: sql => wrap(sql, sqlite.prepare(sql)),
    batch: async statements => Promise.all(statements.map(statement => statement.isQuery ? statement.all() : statement.run())),
  };
  const get = (month = '', identity = owner) => handleMaterialHandling(new Request(base + '/api/material-handling' + month), db, identity, timestamp);
  const send = (kind, target, data, { id = crypto.randomUUID(), status = 201, identity = owner, origin = base } = {}) =>
    handleMaterialHandling(new Request(base + '/api/material-handling', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ id, kind, target, data }),
    }), db, identity, timestamp).then(async response => {
      const result = await response.json();
      assert.ok([status].flat().includes(response.status), JSON.stringify(result));
      return result;
    });
  return { db, get, send };
}

test('RFQ yang disetujui mengalir ke penjualan, pembelian, stok, penagihan, dan laporan', async t => {
  const { db, get, send } = fixture(t);
  const { id } = await createRequest(db, {
    name: 'Staf uji', company: 'Perusahaan uji', email: 'uji@example.test', topic: 'material-handling',
    kind: 'parts', equipment: 'Hoist', capacity: '5 ton', serial: '', part: 'Limit switch',
    message: 'Permintaan barang', quantity: 4,
  });
  await send('item', 'LS-01', { name: 'Limit switch', minimum: 1 });
  await send('order', id, { sku: 'LS-01' }, { status: 409 });
  const markWon = await updateRequest(db, owner, id, {
    status: 'quoted', assignee: 'Sales', follow_up: '',
    workflow: { quote_number: 'QT-1', quote_note: '', quote_amount: 400000,
      quote_state: 'sent', follow_up_date: '', follow_up_result: '', outcome: 'won' },
  });
  assert.equal(markWon.ok, true);

  const receipt = { quantity: 2, reference: 'OPEN-1' };
  const opening = await send('stock_in', 'LS-01', receipt);
  await send('stock_in', 'LS-01', receipt, { id: opening.id, status: 200 });
  await send('stock_in', 'LS-01', receipt, { status: 409 });
  await send('order', id, { sku: 'LS-01' });
  await send('order', id, { sku: 'LS-01' }, { status: 409 });
  const projectRole = { id: 'technician', kind: 'staff', assignments: [{ role: 'project-service', division: 'material-handling' }] };
  const otherDivision = { ...projectRole, assignments: [{ role: 'project-service', division: 'water-technology' }] };
  const project = { reference: 'PROY-1', title: 'Instalasi limit switch', lead: 'Teknisi Uji', date: '2027-01-06' };
  await send('project_open', id, project, { identity: otherDivision, status: 403 });
  await send('project_open', id, project, { identity: projectRole });
  await send('project_open', id, project, { status: 409 });
  await send('project_progress', id, { progress: 40, note: 'Persiapan selesai' }, { identity: projectRole });
  await send('project_progress', id, { progress: 30, note: 'Mundur' }, { status: 409 });
  const job = await send('service_open', id, { reference: 'SRV-1', type: 'installation',
    equipment: 'Hoist S-01', technician: 'Teknisi Uji', date: '2027-01-05', issue: 'Instalasi limit switch' }, { identity: projectRole });
  await send('service_update', job.id, { status: 'in_progress', note: 'Pekerjaan dimulai' }, { identity: projectRole });
  await send('project_progress', id, { progress: 100, note: 'Tutup sebelum kirim' }, { status: 409 });
  const reservations = await Promise.all([
    send('reserve', id, { quantity: 2 }, { status: [201, 409] }),
    send('reserve', id, { quantity: 2 }, { status: [201, 409] }),
  ]);
  assert.equal(reservations.filter(x => x.error === 'mh_cannot_reserve').length, 1);
  await send('release', id, { quantity: 1, reference: 'Ubah alokasi' });
  await send('reserve', id, { quantity: 1 });
  const supplier = await send('supplier', '', { name: 'Pemasok uji', contact: '' });
  const po = await send('purchase', id, { supplier: supplier.id, reference: 'PO-1', quantity: 2, unit_cost: 50000, date: '2027-01-02' });
  await send('receive', po.id, { quantity: 3, reference: 'RCV-1' }, { status: 409 });
  await send('receive', po.id, { quantity: 1, reference: 'RCV-1' });
  await send('receive', po.id, { quantity: 1, reference: 'RCV-2' });
  await send('reserve', id, { quantity: 2 });
  await send('invoice', id, { reference: 'INV-1', date: '2027-01-30' }, { status: 409 });
  await send('ship', id, { quantity: 1, reference: 'SJ-1' });
  await send('ship', id, { quantity: 3, reference: 'SJ-2' });
  await send('invoice', id, { reference: 'INV-1', date: '2027-01-30' }, { status: 409 });
  await send('project_progress', id, { progress: 100, note: 'Tutup sebelum instalasi selesai' }, { status: 409 });
  await send('service_update', job.id, { status: 'resolved', note: 'Pengujian selesai' }, { identity: projectRole });
  await send('service_update', job.id, { status: 'in_progress', note: 'Ubah tiket selesai' }, { status: 409 });
  const closeProject = await send('project_progress', id, { progress: 100, note: 'BAST-01' }, { identity: projectRole });
  await send('project_progress', id, { progress: 100, note: 'BAST-01' }, { identity: projectRole, id: closeProject.id, status: 200 });
  await send('invoice', id, { reference: 'INV-1', date: '2027-01-30' });
  const payment = await send('payment', id, { amount: 150000, reference: 'PAY-1' });
  await send('payment', id, { amount: 150000, reference: 'PAY-1' }, { id: payment.id, status: 200 });
  await send('payment', id, { amount: 260000, reference: 'PAY-2' }, { status: 409 });

  const data = await (await get()).json();
  assert.equal(data.month, '2027-01');
  assert.deepEqual(data.report, { orders: 400000, billed: 400000, collected: 150000,
    receivables: 250000, overdue: 0, low_stock: 1, open_purchases: 0, open_orders: 0,
    po_value: 100000, received_po_value: 100000, open_projects: 0, late_projects: 0, completed_projects: 1, open_services: 0 });
  assert.equal(data.projects[0].progress, 100);
  assert.equal(data.projects[0].billed, 1);
  assert.equal(data.services[0].status, 'resolved');
  assert.equal(data.projectActivity.filter(entry => entry.kind === 'project_progress').length, 2);
  const limited = await (await get('', projectRole)).json();
  assert.equal(limited.report, undefined);
  assert.equal(limited.invoices, undefined);
  assert.equal(limited.projects[0].quote_number, 'QT-1');
  assert.equal(data.items[0].on_hand, 0);
  assert.equal(data.items[0].reserved, 0);
  assert.equal(data.purchases[0].received, 2);
  assert.equal(data.invoices[0].paid, 150000);
  assert.equal(data.orders.length, 0);
  assert.equal(data.requests.length, 0);
  assert.equal(data.activity.filter(entry => entry.kind === 'payment').length, 1);
  const previous = await (await get('?month=2026-12')).json();
  assert.equal(previous.report.billed, 0);
  assert.equal(previous.report.received_po_value, 0);
  assert.equal(previous.report.receivables, 250000);
  await send('payment', id, { amount: 250000, reference: 'PAY-2' }, { id: closeProject.id, status: 409 });
  await send('payment', id, { amount: 250000, reference: 'PAY-2' });
  const paid = await (await get()).json();
  assert.equal(paid.report.receivables, 0);
  assert.equal(paid.report.collected, 400000);
  assert.equal(paid.invoices[0].paid, 400000);
});

test('akses dan validasi workspace diterapkan dari sisi server', async t => {
  const { get, send } = fixture(t);
  const guestPage = materialHandlingPage(null, '<h1>Material Handling</h1>');
  assert.equal(guestPage.status, 302);
  assert.equal(guestPage.headers.get('location'), '/internal/staff');
  assert.equal(materialHandlingPage({ id: 'other', email: 'staf@example.test' }, 'private').status, 403);
  const ownerPage = materialHandlingPage(owner, '<h1>Material Handling</h1>');
  assert.equal(await ownerPage.text(), '<h1>Material Handling</h1>');
  assert.match(ownerPage.headers.get('cache-control'), /no-store/);
  assert.equal((await get('', null)).status, 403);
  assert.equal((await get('', { id: 'other', email: 'staf@example.test' })).status, 403);
  assert.equal((await get('?month=2026-99')).status, 400);
  await send('item', 'MH1', { name: 'Barang', minimum: 0 }, { status: 403, origin: 'https://outside.example' });
  await send('item', 'MH1', { name: 'Barang', minimum: -1 }, { status: 400 });
  const data = await (await get()).json();
  assert.equal(data.items.length, 0);
  assert.equal(data.activity.length, 0);
});
