import { validateRequest } from './request-validation.mjs';

// Identity must come from the hosting platform's verified request headers, never JSON.
const ownerEmail = 'tommy@camenia.com';
const statuses = new Set(['new', 'processing', 'quoted', 'closed']);
export function authorized(identity) {
  return Boolean(identity?.id && identity?.email?.toLowerCase() === ownerEmail);
}

export async function createRequest(db, input, { id = crypto.randomUUID(), now = new Date().toISOString() } = {}) {
  const result = validateRequest(input);
  if (result.error) return { error: result.error };
  const { name, email, phone, topic, message } = result.data;
  await db.prepare('INSERT INTO sales_requests (id, created_at, updated_at, name, email, phone, topic, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, now, now, name, email, phone, topic, message).run();
  return { id };
}

export async function listRequests(db, identity) {
  if (!authorized(identity)) return { error: 'forbidden' };
  const result = await db.prepare('SELECT id, created_at, updated_at, name, email, phone, topic, message, status, assignee, follow_up FROM sales_requests WHERE NOT EXISTS (SELECT 1 FROM archived_requests WHERE request_id = sales_requests.id) ORDER BY created_at DESC LIMIT 200').all();
  return { requests: result.results };
}

export async function archiveRequest(db, identity, id, now = new Date().toISOString()) {
  if (!authorized(identity)) return { error: 'forbidden' };
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return { error: 'invalid_fields' };
  const result = await db.prepare('INSERT OR IGNORE INTO archived_requests (request_id, archived_at) SELECT id, ? FROM sales_requests WHERE id = ?').bind(now, id).run();
  return result.meta?.changes ? { ok: true } : { error: 'not_found' };
}

export async function updateRequest(db, identity, id, input, now = new Date().toISOString()) {
  if (!authorized(identity)) return { error: 'forbidden' };
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) || !input || typeof input !== 'object' ||
      !statuses.has(input.status) || typeof input.assignee !== 'string' || input.assignee.length > 100 ||
      typeof input.follow_up !== 'string' || input.follow_up.length > 4000) return { error: 'invalid_fields' };
  const result = await db.prepare('UPDATE sales_requests SET status = ?, assignee = ?, follow_up = ?, updated_at = ? WHERE id = ?')
    .bind(input.status, input.assignee.trim(), input.follow_up.trim(), now, id).run();
  return result.meta?.changes ? { ok: true } : { error: 'not_found' };
}
