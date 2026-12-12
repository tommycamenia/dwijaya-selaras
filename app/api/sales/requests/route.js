import { env } from 'cloudflare:workers';
import { handleSalesRequest } from '../../../../sales/http.mjs';
export const dynamic = 'force-dynamic';
function identity(request) { return { id: request.headers.get('oai-authenticated-user-id'), email: request.headers.get('oai-authenticated-user-email') }; }
export async function GET(request) { return handleSalesRequest(request, env.DB, identity(request)); }
export async function POST(request) { return handleSalesRequest(request, env.DB, identity(request)); }
export async function OPTIONS(request) { return handleSalesRequest(request, env.DB, identity(request)); }
