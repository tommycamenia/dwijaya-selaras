import { env } from 'cloudflare:workers';
import { handleSalesRequest } from '../../../../../sales/http.mjs';
import { dashboardIdentity } from '../../../../../staff/auth.mjs';
export const dynamic = 'force-dynamic';
const handle = async request => handleSalesRequest(request, env.DB, await dashboardIdentity(request, env.DB));
export { handle as PATCH, handle as DELETE };
