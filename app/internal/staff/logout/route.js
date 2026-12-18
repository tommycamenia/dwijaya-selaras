import { env } from 'cloudflare:workers';
import { endStaffSession } from '../../../../staff/auth.mjs';

export async function POST(request) {
  const headers = { 'cache-control': 'no-store' };
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return new Response(null, { status: 403, headers });
  }
  const cookie = await endStaffSession(request, env.DB);
  return new Response(null, { status: 303, headers: { ...headers, location: '/internal/staff', 'set-cookie': cookie } });
}
