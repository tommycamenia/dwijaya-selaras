import { env } from 'cloudflare:workers';
import markup from '../../../staff/index.html?raw';
import accounts from '../../../staff/accounts.html?raw';
import { dashboardIdentity } from '../../../staff/auth.mjs';
import { portalResponse, staffPortal } from '../../../staff/session-controls.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return portalResponse(markup.replace('<!-- account-management -->', accounts), await dashboardIdentity(request, env.DB), staffPortal);
}
