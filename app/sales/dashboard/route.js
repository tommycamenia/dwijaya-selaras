import { env } from 'cloudflare:workers';
import markup from '../../../sales/dashboard.html?raw';
import { dashboardIdentity } from '../../../staff/auth.mjs';
import { canSell, materialPermissions } from '../../../staff/access.mjs';
import { renderSessionControl } from '../../../staff/session-controls.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const identity = await dashboardIdentity(request, env.DB);
  const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
  if (!identity || identity.mustChange) return new Response(null, {
    status: 302, headers: { ...headers, location: '/internal/staff' },
  });
  if (!canSell(identity)) return new Response('Akses Sales tidak tersedia untuk penugasan Anda.', { status: 403, headers });
  const operations = materialPermissions(identity);
  const workspaceLink = operations ? '<a href="/internal/material-handling">Material Handling</a>' : '';
  const ordersLink = operations?.owner || operations?.views?.includes('requests')
    ? '<a href="/internal/material-handling#penawaran">Penawaran ke pesanan</a>' : '';
  return new Response(renderSessionControl(markup.replace('<!-- material-workspace -->', workspaceLink + ordersLink), identity), { headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } });
}
