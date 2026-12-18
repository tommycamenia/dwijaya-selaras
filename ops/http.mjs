import { materialPermissions } from '../staff/access.mjs';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const sku = /^[A-Z0-9][A-Z0-9._-]{0,39}$/;
const quantity = value => Number.isSafeInteger(value) && value > 0 && value <= 100000;
const money = value => Number.isSafeInteger(value) && value > 0 && value <= 999999999999;
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const fields = {
  item: { name: v => text(v, 120), minimum: v => Number.isSafeInteger(v) && v >= 0 && v <= 100000 },
  supplier: { name: v => text(v, 120), contact: v => typeof v === 'string' && v.length <= 200 },
  stock_in: { quantity, reference: v => text(v, 80) },
  order: { sku: v => sku.test(v) },
  reserve: { quantity },
  release: { quantity, reference: v => text(v, 80) },
  purchase: { supplier: v => uuid.test(v), reference: v => text(v, 80), quantity, unit_cost: money, date },
  receive: { quantity, reference: v => text(v, 80) },
  ship: { quantity, reference: v => text(v, 80) },
  invoice: { reference: v => text(v, 80), date },
  payment: { amount: money, reference: v => text(v, 80) },
  project_open: { reference: v => text(v, 80), title: v => text(v, 120), lead: v => text(v, 100), date },
  project_progress: { progress: v => Number.isInteger(v) && v >= 0 && v <= 100, note: v => text(v, 500) },
  service_open: {
    reference: v => text(v, 80), type: v => ['installation', 'commissioning', 'maintenance', 'repair', 'warranty'].includes(v),
    equipment: v => text(v, 120), technician: v => text(v, 100), date, issue: v => text(v, 500),
  },
  service_update: { status: v => ['in_progress', 'resolved'].includes(v), note: v => text(v, 500) },
};

function parseAction(input) {
  if (!input || typeof input.id !== 'string' || !uuid.test(input.id) ||
      typeof input.kind !== 'string' || !Object.hasOwn(fields, input.kind) ||
      typeof input.target !== 'string' || !input.data || typeof input.data !== 'object') return null;
  const { id, kind, target } = input;
  const targetPattern = ['item', 'stock_in'].includes(kind) ? sku : kind === 'supplier' ? /^$/ : uuid;
  if (!targetPattern.test(target)) return null;
  const data = {};
  for (const [name, valid] of Object.entries(fields[kind])) {
    const raw = input.data[name];
    const value = typeof raw === 'string' ? raw.trim() : raw;
    if (!valid(value)) return null;
    data[name] = value;
  }
  return { id, kind, target, payload: JSON.stringify(data) };
}

const businessErrors = /mh_(item_missing|quote_required|cannot_reserve|cannot_ship|cannot_release|cannot_purchase|supplier_missing|cannot_receive|shipment_required|cannot_pay|duplicate|project_order_required|invalid_progress|project_work_pending|project_missing|service_closed|project_incomplete)/;
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

export function materialHandlingPage(identity, markup) {
  const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
  if (!identity?.id || identity.mustChange) {
    return new Response(null, {
      status: 302, headers: { ...headers, location: '/internal/staff' },
    });
  }
  if (!materialPermissions(identity)) return new Response('Akses Material Handling tidak tersedia untuk penugasan Anda.', { status: 403, headers });
  return new Response(markup, { headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } });
}

async function applyAction(db, actor, action, now) {
  const { id, kind, target, payload } = action;
  const table = kind.startsWith('project_') || kind.startsWith('service_') ? 'mh_project_actions' : 'mh_actions';
  try {
    const result = await db.prepare(
      `INSERT INTO ${table}(id,actor,kind,target,payload,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
    ).bind(id, actor, kind, target, payload, now).run();
    if (result.meta.changes) return json({ id }, 201);
    const [original] = (await db.prepare(`SELECT actor,kind,target,payload FROM ${table} WHERE id=?`).bind(id).all()).results;
    return original && original.actor === actor && original.kind === kind && original.target === target && original.payload === payload
      ? json({ id }) : json({ error: 'mh_duplicate' }, 409);
  } catch (error) {
    const message = String(error.message);
    const conflict = message.match(businessErrors)?.[0] ??
      (/UNIQUE constraint failed/.test(message) ? 'mh_duplicate' : null);
    if (conflict) return json({ error: conflict }, 409);
    throw error;
  }
}

async function workspace(db, month, today, permission) {
  const queries = {
    requests: db.prepare(`SELECT r.id,r.name,r.company,r.part,r.quantity,r.quote_number,r.quote_amount,
      r.quote_state,r.outcome FROM sales_requests r WHERE r.topic='material-handling' AND r.kind='parts'
      AND NOT EXISTS (SELECT 1 FROM archived_requests a WHERE a.request_id=r.id)
      AND NOT EXISTS (SELECT 1 FROM mh_orders o WHERE o.id=r.id) ORDER BY r.created_at DESC LIMIT 100`),
    items: db.prepare('SELECT * FROM mh_items ORDER BY sku'),
    suppliers: db.prepare('SELECT * FROM mh_suppliers ORDER BY name'),
    orders: db.prepare(`SELECT o.*,j.progress project_progress, coalesce((SELECT sum(p.quantity-p.received) FROM mh_purchases p WHERE p.order_id=o.id),0) inbound
      FROM mh_orders o LEFT JOIN mh_projects j ON j.id=o.id WHERE NOT EXISTS (SELECT 1 FROM mh_invoices i WHERE i.id=o.id)
      ORDER BY o.created_at DESC LIMIT 100`),
    purchases: db.prepare(`SELECT p.*, o.sku, s.name supplier FROM mh_purchases p
      JOIN mh_orders o ON o.id=p.order_id JOIN mh_suppliers s ON s.id=p.supplier_id
      ORDER BY (p.received<p.quantity) DESC,p.created_at DESC LIMIT 100`),
    invoices: db.prepare(`SELECT i.*,o.customer FROM mh_invoices i JOIN mh_orders o ON o.id=i.id
      ORDER BY (i.paid<i.amount) DESC,i.created_at DESC LIMIT 100`),
    projectCandidates: db.prepare(`SELECT o.id,o.quote_number,o.customer FROM mh_orders o
      WHERE NOT EXISTS (SELECT 1 FROM mh_projects j WHERE j.id=o.id) ORDER BY o.created_at DESC LIMIT 100`),
    projects: db.prepare(`SELECT j.*,o.customer,o.quote_number,o.sku,o.quantity,o.shipped,i.id IS NOT NULL AS billed
      FROM mh_projects j JOIN mh_orders o ON o.id=j.id LEFT JOIN mh_invoices i ON i.id=o.id
      ORDER BY (j.progress<100) DESC,j.updated_at DESC LIMIT 100`),
    services: db.prepare(`SELECT s.*,j.reference project_reference,j.title project_title
      FROM mh_service_jobs s JOIN mh_projects j ON j.id=s.project_id
      ORDER BY (s.status<>'resolved') DESC,s.scheduled_on,s.updated_at DESC LIMIT 200`),
    projectActivity: db.prepare(`SELECT a.kind,a.payload,a.created_at,a.actor,
      coalesce(j.reference,s.reference) reference FROM mh_project_actions a
      LEFT JOIN mh_projects j ON j.id=a.target LEFT JOIN mh_service_jobs s ON s.id=a.target
      ORDER BY a.created_at DESC,a.rowid DESC LIMIT 50`),
    activity: db.prepare('SELECT kind,target,payload,created_at,actor FROM mh_actions ORDER BY created_at DESC,rowid DESC LIMIT 50'),
    report: db.prepare(`SELECT
      (SELECT coalesce(sum(amount),0) FROM mh_orders WHERE strftime('%Y-%m',created_at,'+7 hours')=?1) orders,
      (SELECT coalesce(sum(amount),0) FROM mh_invoices WHERE strftime('%Y-%m',created_at,'+7 hours')=?1) billed,
      (SELECT coalesce(sum(json_extract(payload,'$.amount')),0) FROM mh_actions WHERE kind='payment' AND strftime('%Y-%m',created_at,'+7 hours')=?1) collected,
      (SELECT coalesce(sum(amount-paid),0) FROM mh_invoices) receivables,
      (SELECT coalesce(sum(amount-paid),0) FROM mh_invoices WHERE due_on<?2) overdue,
      (SELECT count(*) FROM mh_items WHERE on_hand-reserved<=minimum) low_stock,
      (SELECT count(*) FROM mh_purchases WHERE received<quantity) open_purchases,
      (SELECT count(*) FROM mh_orders WHERE shipped<quantity) open_orders,
      (SELECT total(quantity*unit_cost) FROM mh_purchases WHERE strftime('%Y-%m',created_at,'+7 hours')=?1) po_value,
      (SELECT total(json_extract(a.payload,'$.quantity')*p.unit_cost) FROM mh_actions a
        JOIN mh_purchases p ON p.id=a.target WHERE a.kind='receive' AND strftime('%Y-%m',a.created_at,'+7 hours')=?1) received_po_value,
      (SELECT count(*) FROM mh_projects WHERE progress<100) open_projects,
      (SELECT count(*) FROM mh_projects WHERE progress<100 AND due_on<?2) late_projects,
      (SELECT count(*) FROM mh_projects WHERE progress=100 AND strftime('%Y-%m',updated_at,'+7 hours')=?1) completed_projects,
      (SELECT count(*) FROM mh_service_jobs WHERE status<>'resolved') open_services`).bind(month, today),
  };
  const visible = Object.entries(queries).filter(([key]) => permission.owner || permission.views.includes(key));
  const results = await db.batch(visible.map(([, query]) => query));
  const data = Object.fromEntries(visible.map(([key], index) => [key, results[index].results]));
  if (!permission.financial && data.orders) {
    data.orders = data.orders.map(({ amount, ...order }) => order);
  }
  if (!permission.owner && !permission.purchaseCosts && data.purchases) {
    data.purchases = data.purchases.map(({ unit_cost, ...purchase }) => purchase);
  }
  return { ...data, report: data.report?.[0], month, permissions: permission };
}

export async function handleMaterialHandling(request, db, identity, now = new Date().toISOString()) {
  const permission = materialPermissions(identity);
  if (!permission) return json({ error: 'forbidden' }, 403);
  const url = new URL(request.url);
  const today = new Date(Date.parse(now) + 7 * 3600000).toISOString().slice(0, 10);
  if (request.method === 'GET') {
    const month = url.searchParams.get('month') ?? today.slice(0, 7);
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? json(await workspace(db, month, today, permission)) : json({ error: 'invalid_month' }, 400);
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (request.headers.get('origin') !== url.origin) return json({ error: 'forbidden' }, 403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: 'invalid_content_type' }, 415);
  }
  const body = await request.text();
  if (new TextEncoder().encode(body).length > 8192) return json({ error: 'too_large' }, 413);
  let input;
  try { input = JSON.parse(body); } catch { return json({ error: 'invalid_request' }, 400); }
  const action = parseAction(input);
  if (!action) return json({ error: 'invalid_fields' }, 400);
  if (!permission.owner && !permission.actions.includes(action.kind)) return json({ error: 'forbidden' }, 403);
  return applyAction(db, identity.id, action, now);
}
