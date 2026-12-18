import { env } from 'cloudflare:workers';
import markup from '../../../staff/index.html?raw';
import { dashboardIdentity } from '../../../staff/auth.mjs';
import { renderSessionControl } from '../../../staff/session-controls.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const identity = await dashboardIdentity(request, env.DB);
  return new Response(renderSessionControl(markup, identity), { headers: { 'content-type': 'text/html; charset=utf-8',
    'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
}
