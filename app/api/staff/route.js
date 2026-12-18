import { env } from 'cloudflare:workers';
import { handleStaff } from '../../../staff/http.mjs';

export const dynamic = 'force-dynamic';
const handle = request => handleStaff(request, env.DB, undefined, env.SUPER_ADMIN_ENCRYPTION_KEY);
export { handle as GET, handle as POST };
