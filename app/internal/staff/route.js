import markup from '../../../staff/index.html?raw';

export function GET() {
  return new Response(markup, { headers: { 'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
