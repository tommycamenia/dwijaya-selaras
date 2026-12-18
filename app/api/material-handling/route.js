import { env } from 'cloudflare:workers';
import { handleMaterialHandling } from '../../../ops/http.mjs';
import { dashboardIdentity } from '../../../staff/auth.mjs';

export const dynamic = 'force-dynamic';

async function handle(request) {
  return handleMaterialHandling(request, env.DB, await dashboardIdentity(request, env.DB));
}

export { handle as GET, handle as POST };
