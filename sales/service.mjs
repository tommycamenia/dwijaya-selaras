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
  const { name, email, phone, topic, message, kind, company = '', equipment = '', capacity = '', serial = '', part = '', quantity = 0 } = result.data;
  await db.prepare('INSERT INTO sales_requests (id, created_at, updated_at, name, email, phone, topic, message, kind, company, equipment, capacity, serial, part, quantity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, now, now, name, email, phone, topic, message, kind, company, equipment, capacity, serial, part, quantity).run();
  return { id };
}

export async function listRequests(db, identity) {
  if (!authorized(identity)) return { error: 'forbidden' };
  const result = await db.prepare('SELECT * FROM sales_requests WHERE NOT EXISTS (SELECT 1 FROM archived_requests WHERE request_id = sales_requests.id) ORDER BY created_at DESC LIMIT 200').all();
  const events = await db.prepare('SELECT request_id, created_at, description FROM sales_events ORDER BY created_at DESC LIMIT 2000').all();
  const byRequest = new Map();
  for (const event of events.results) { const list = byRequest.get(event.request_id) || []; if (list.length < 20) list.push(event); byRequest.set(event.request_id, list); }
  return { requests: result.results.map((record) => ({ ...record, events: byRequest.get(record.id) || [] })) };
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
  const workflow = input.workflow;
  if (workflow !== undefined) {
    const textLimits = { quote_number: 50, quote_note: 600, follow_up_result: 180 };
    if (!workflow || typeof workflow !== 'object' || Array.isArray(workflow)) return { error: 'invalid_fields' };
    for (const [key, limit] of Object.entries(textLimits)) if (typeof workflow[key] !== 'string' || workflow[key].length > limit) return { error: 'invalid_fields' };
    if (!['none', 'draft', 'sent'].includes(workflow.quote_state) || !['', 'won', 'lost'].includes(workflow.outcome) ||
        !Number.isSafeInteger(workflow.quote_amount) || workflow.quote_amount < 0 || workflow.quote_amount > 999999999999 ||
        typeof workflow.follow_up_date !== 'string' || (workflow.follow_up_date && !/^\d{4}-\d{2}-\d{2}$/.test(workflow.follow_up_date))) return { error: 'invalid_fields' };
    if (workflow.quote_state !== 'none' && (!workflow.quote_number.trim() || workflow.quote_amount < 1)) return { error: 'invalid_fields' };
  }
  const statement = workflow
    ? db.prepare('UPDATE sales_requests SET status=?, assignee=?, follow_up=?, updated_at=?, quote_number=?, quote_amount=?, quote_note=?, quote_state=?, follow_up_date=?, follow_up_result=?, outcome=? WHERE id=?')
      .bind(input.status, input.assignee.trim(), input.follow_up.trim(), now, workflow.quote_number.trim(), workflow.quote_amount, workflow.quote_note.trim(), workflow.quote_state, workflow.follow_up_date, workflow.follow_up_result.trim(), workflow.outcome, id)
    : db.prepare('UPDATE sales_requests SET status = ?, assignee = ?, follow_up = ?, updated_at = ? WHERE id = ?')
      .bind(input.status, input.assignee.trim(), input.follow_up.trim(), now, id);
  const event = db.prepare('INSERT INTO sales_events (id, request_id, created_at, description) SELECT ?, id, ?, ? FROM sales_requests WHERE id = ?')
    .bind(crypto.randomUUID(), now, workflow ? 'Penawaran atau tindak lanjut diperbarui' : 'Status atau tindak lanjut diperbarui', id);
  const [result] = await db.batch([statement, event]);
  return result.meta?.changes ? { ok: true } : { error: 'not_found' };
}
