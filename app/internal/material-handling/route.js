import { env } from 'cloudflare:workers';
import markup from '../../../ops/index.html?raw';
import { materialHandlingPage } from '../../../ops/http.mjs';
import { dashboardIdentity } from '../../../staff/auth.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return materialHandlingPage(await dashboardIdentity(request, env.DB), markup);
}
