import { createRequest, listRequests, updateRequest, archiveRequest } from './service.mjs';

const origins = new Set([
  'https://dwijaya-selaras.workspace-984389.chatgpt.site',
  'https://tommycamenia.github.io',
  'https://www.dwijayaselaras.com',
]);
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});

// Only call behind Sites dispatch; identity must be injected by the trusted host.
export async function handleSalesRequest(request, db, identity) {
  const url = new URL(request.url), origin = request.headers.get('origin');
  const cors = origin && origins.has(origin) ? { 'access-control-allow-origin': origin, 'vary': 'Origin' } : {};
  if (request.method === 'OPTIONS' && url.pathname === '/api/sales/requests') {
    if (!origin || !origins.has(origin)) return json({ error: 'forbidden' }, 403);
    return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } });
  }
  if (request.method === 'POST' && url.pathname === '/api/sales/requests') {
    if (!origin || !origins.has(origin)) return json({ error: 'forbidden' }, 403);
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({ error: 'invalid_content_type' }, 415, cors);
    const text = await request.text();
    if (new TextEncoder().encode(text).length > 8192) return json({ error: 'too_large' }, 413, cors);
    let input; try { input = JSON.parse(text); } catch { return json({ error: 'invalid_request' }, 400, cors); }
    if (input?.website) return json({ error: 'invalid_request' }, 400, cors);
    const result = await createRequest(db, input);
    return json(result, result.error ? 400 : 201, cors);
  }
  if (request.method === 'GET' && url.pathname === '/api/sales/requests') {
    const result = await listRequests(db, identity);
    return json(result, result.error ? 403 : 200);
  }
  const match = url.pathname.match(/^\/api\/sales\/requests\/([0-9a-f-]+)$/i);
  if (request.method === 'DELETE' && match) {
    if (!origin || origin !== url.origin) return json({ error: 'forbidden' }, 403);
    const result = await archiveRequest(db, identity, match[1]);
    return json(result, result.error === 'forbidden' ? 403 : result.error === 'not_found' ? 404 : result.error ? 400 : 200);
  }
  if (request.method === 'PATCH' && match) {
    // Writes to the dashboard must be same-origin to prevent cross-site requests.
    if (!origin || origin !== url.origin) return json({ error: 'forbidden' }, 403);
    const text = await request.text();
    if (new TextEncoder().encode(text).length > 8192) return json({ error: 'too_large' }, 413);
    let input; try { input = JSON.parse(text); } catch { return json({ error: 'invalid_request' }, 400); }
    const result = await updateRequest(db, identity, match[1], input);
    return json(result, result.error === 'forbidden' ? 403 : result.error === 'not_found' ? 404 : result.error ? 400 : 200);
  }
  return json({ error: 'not_found' }, 404);
}
