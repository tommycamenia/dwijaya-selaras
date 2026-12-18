import { env } from 'cloudflare:workers';
import { dashboardIdentity, endStaffSession } from '../../../../staff/auth.mjs';
import { portalHome } from '../../../../staff/session-controls.mjs';

export async function POST(request) {
  const headers = { 'cache-control': 'no-store' };
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return new Response(null, { status: 403, headers });
  }
  const location = portalHome(await dashboardIdentity(request, env.DB));
  const cookie = await endStaffSession(request, env.DB);
  return new Response(null, { status: 303, headers: { ...headers, location, 'set-cookie': cookie } });
}
