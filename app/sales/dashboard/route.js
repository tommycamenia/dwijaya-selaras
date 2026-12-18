import { env } from 'cloudflare:workers';
import markup from '../../../sales/dashboard.html?raw';
import { dashboardIdentity } from '../../../staff/auth.mjs';
import { canSell } from '../../../staff/access.mjs';
import { renderSessionControl } from '../../../staff/session-controls.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const identity = await dashboardIdentity(request, env.DB);
  const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
  if (!identity || identity.mustChange) return new Response(null, {
    status: 302, headers: { ...headers, location: '/internal/staff' },
  });
  if (!canSell(identity)) return new Response('Akses Sales tidak tersedia untuk penugasan Anda.', { status: 403, headers });
  return new Response(renderSessionControl(markup, identity), { headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } });
}
