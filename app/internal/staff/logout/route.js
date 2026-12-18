import { env } from 'cloudflare:workers';
import { endStaffSession, siteOwner } from '../../../../staff/auth.mjs';
import { ownerSignOutPath } from '../../../../staff/session-controls.mjs';

export async function POST(request) {
  const headers = { 'cache-control': 'no-store' };
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return new Response(null, { status: 403, headers });
  }
  const cookie = await endStaffSession(request, env.DB);
  const location = siteOwner(request) ? ownerSignOutPath : '/internal/staff';
  return new Response(null, { status: 303, headers: { ...headers, location, 'set-cookie': cookie } });
}
