import { env } from 'cloudflare:workers';
import { handleSalesRequest } from '../../../../sales/http.mjs';
import { dashboardIdentity } from '../../../../staff/auth.mjs';
export const dynamic = 'force-dynamic';
export async function GET(request) { return handleSalesRequest(request, env.DB, await dashboardIdentity(request, env.DB)); }
export function POST(request) { return handleSalesRequest(request, env.DB, null); }
export function OPTIONS(request) { return handleSalesRequest(request, env.DB, null); }
