import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleSalesRequest } from './http.mjs';

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_sales_requests.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../drizzle/0001_archived_requests.sql', import.meta.url), 'utf8'));
  return { prepare(query) { return {
    bind(...args) { return { run: async () => ({ meta: { changes: Number(sqlite.prepare(query).run(...args).changes) } }) }; },
    all: async () => ({ results: sqlite.prepare(query).all() }),
  }; } };
}
const base = 'https://dwijaya-selaras.workspace-984389.chatgpt.site';
const owner = { id: 'owner', email: 'tommy@camenia.com' };
const input = { name: 'Uji', email: 'test@example.com', phone: '', topic: 'general', message: 'Permintaan uji' };
const request = (path, init = {}) => new Request(base + path, init);

test('public request is stored; only the owner can read or update it', async () => {
  const db = database();
  const response = await handleSalesRequest(request('/api/sales/requests', { method: 'POST', headers: { origin: 'https://tommycamenia.github.io', 'content-type': 'application/json' }, body: JSON.stringify(input) }), db, null);
  assert.equal(response.status, 201);
  const { id } = await response.json();
  assert.equal((await handleSalesRequest(request('/api/sales/requests'), db, null)).status, 403);
  assert.equal((await handleSalesRequest(request('/api/sales/requests'), db, { id: 'other', email: 'other@example.com' })).status, 403);
  const list = await handleSalesRequest(request('/api/sales/requests'), db, owner);
  assert.equal((await list.json()).requests[0].id, id);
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
