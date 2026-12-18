import { env } from 'cloudflare:workers';
import markup from '../../../staff/admin.html?raw';
import { dashboardIdentity } from '../../../staff/auth.mjs';
import { adminPortal, portalResponse } from '../../../staff/session-controls.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return portalResponse(markup, await dashboardIdentity(request, env.DB), adminPortal);
}
