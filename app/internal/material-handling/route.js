import markup from '../../../ops/index.html?raw';
import { materialHandlingPage, readSiteIdentity } from '../../../ops/http.mjs';

export const dynamic = 'force-dynamic';

export function GET(request) {
  return materialHandlingPage(readSiteIdentity(request), markup);
}
