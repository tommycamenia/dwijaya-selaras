import { env } from 'cloudflare:workers';
import { handleSalesRequest } from '../../../../../sales/http.mjs';
export const dynamic = 'force-dynamic';
export async function PATCH(request) { return handleSalesRequest(request, env.DB, { id: request.headers.get('oai-authenticated-user-id'), email: request.headers.get('oai-authenticated-user-email') }); }
export async function DELETE(request) { return handleSalesRequest(request, env.DB, { id: request.headers.get('oai-authenticated-user-id'), email: request.headers.get('oai-authenticated-user-email') }); }
