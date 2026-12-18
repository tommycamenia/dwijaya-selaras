import { env } from 'cloudflare:workers';
import markup from '../../../ops/index.html?raw';
import { materialHandlingPage } from '../../../ops/http.mjs';
import { dashboardIdentity } from '../../../staff/auth.mjs';
import { renderSessionControl } from '../../../staff/session-controls.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const identity = await dashboardIdentity(request, env.DB);
  return materialHandlingPage(identity, renderSessionControl(markup, identity));
}
