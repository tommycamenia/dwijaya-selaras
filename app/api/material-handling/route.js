import { env } from 'cloudflare:workers';
import { handleMaterialHandling, readSiteIdentity } from '../../../ops/http.mjs';

export const dynamic = 'force-dynamic';

function handle(request) {
  return handleMaterialHandling(request, env.DB, readSiteIdentity(request));
}

export { handle as GET, handle as POST };
