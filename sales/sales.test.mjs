import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleSalesRequest } from './http.mjs';

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_sales_requests.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../drizzle/0001_archived_requests.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../drizzle/0002_sales_workspace.sql', import.meta.url), 'utf8'));
  return { async batch(statements) { return Promise.all(statements.map((statement) => statement.run())); }, prepare(query) { return {
    bind(...args) { return {
      run: async () => ({ meta: { changes: Number(sqlite.prepare(query).run(...args).changes) } }),
      all: async () => ({ results: sqlite.prepare(query).all(...args) }),
    }; },
    all: async () => ({ results: sqlite.prepare(query).all() }),
  }; } };
}
const base = 'https://dwijaya-selaras.workspace-984389.chatgpt.site';
const owner = { id: 'super-admin', kind: 'super-admin', email: 'admin@example.test' };
const input = { name: 'Uji', email: 'test@example.com', phone: '', topic: 'general', message: 'Permintaan uji' };
const request = (path, init = {}) => new Request(base + path, init);

test('workspace migration preserves existing contact and archive records', () => {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0000_sales_requests.sql', '0001_archived_requests.sql']) sqlite.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), 'utf8'));
  sqlite.prepare('INSERT INTO sales_requests (id, created_at, updated_at, name, email, topic, message) VALUES (?, ?, ?, ?, ?, ?, ?)').run('old', '2026-01-01', '2026-01-01', 'Existing', 'old@example.com', 'general', 'Preserve');
  sqlite.prepare('INSERT INTO archived_requests (request_id, archived_at) VALUES (?, ?)').run('old', '2026-01-02');
  sqlite.exec(readFileSync(new URL('../drizzle/0002_sales_workspace.sql', import.meta.url), 'utf8'));
  assert.equal(sqlite.prepare('SELECT message, kind FROM sales_requests WHERE id = ?').get('old').message, 'Preserve');
  assert.equal(sqlite.prepare('SELECT kind FROM sales_requests WHERE id = ?').get('old').kind, 'contact');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM archived_requests').get().count, 1);
});

test('public requests are stored and a Super Admin can read and update them', async () => {
  const db = database();
  const response = await handleSalesRequest(request('/api/sales/requests', { method: 'POST', headers: { origin: 'https://tommycamenia.github.io', 'content-type': 'application/json' }, body: JSON.stringify({ ...input, topic: 'landscape' }) }), db, null);
  assert.equal(response.status, 201);
  const { id } = await response.json();
  assert.equal((await handleSalesRequest(request('/api/sales/requests'), db, null)).status, 403);
  assert.equal((await handleSalesRequest(request('/api/sales/requests'), db, { id: 'other', email: 'other@example.com' })).status, 403);
  const list = await handleSalesRequest(request('/api/sales/requests'), db, owner);
  const [stored] = (await list.json()).requests;
  assert.equal(stored.id, id);
  assert.equal(stored.topic, 'landscape');
  const update = (origin, identity) => handleSalesRequest(request(`/api/sales/requests/${id}`, { method: 'PATCH', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'processing', assignee: 'Tommy', follow_up: 'Uji' }) }), db, identity);
  assert.equal((await update('https://evil.example', owner)).status, 403);
  assert.equal((await update(base, null)).status, 403);
  assert.equal((await update(base, owner)).status, 200);
  const archive = (origin, identity) => handleSalesRequest(request(`/api/sales/requests/${id}`, { method: 'DELETE', headers: { origin } }), db, identity);
  assert.equal((await archive(base, null)).status, 403);
  assert.equal((await archive('https://evil.example', owner)).status, 403);
  assert.equal((await archive(base, owner)).status, 200);
  assert.equal((await (await handleSalesRequest(request('/api/sales/requests'), db, owner)).json()).requests.length, 0);
});

test('rejects invalid input and unapproved cross-origin submissions', async () => {
  const db = database();
  const post = (origin, body) => handleSalesRequest(request('/api/sales/requests', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), db, null);
  assert.equal((await post('https://evil.example', input)).status, 403);
  assert.equal((await post('https://tommycamenia.github.io', { ...input, email: 'invalid' })).status, 400);
  assert.equal((await post('https://tommycamenia.github.io', { ...input, message: 'x'.repeat(4001) })).status, 400);
});

test('parts request and sales workflow persist without exposing data to others', async () => {
  const db = database();
  const parts = { ...input, kind: 'parts', company: 'PT Contoh', equipment: 'Wire Rope Hoist', capacity: '5 ton', serial: 'ABC', part: 'Limit switch', quantity: '2' };
  const post = (body) => handleSalesRequest(request('/api/sales/requests', { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify(body) }), db, null);
  assert.equal((await post({ ...parts, quantity: 0 })).status, 400);
  const created = await post(parts); assert.equal(created.status, 201); const { id } = await created.json();
  const workflow = { quote_number: 'Q-123', quote_amount: 100000, quote_note: 'Uji', quote_state: 'sent', follow_up_date: '2026-12-15', follow_up_result: '', outcome: '' };
  const update = await handleSalesRequest(request(`/api/sales/requests/${id}`, { method: 'PATCH', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'quoted', assignee: 'Tommy', follow_up: 'Hubungi pelanggan', workflow }) }), db, owner);
  assert.equal(update.status, 200);
  const list = await (await handleSalesRequest(request('/api/sales/requests'), db, owner)).json();
  assert.equal(list.requests[0].part, 'Limit switch'); assert.equal(list.requests[0].quantity, 2);
  assert.equal(list.requests[0].quote_number, 'Q-123'); assert.equal(list.requests[0].events.length, 1);
});
