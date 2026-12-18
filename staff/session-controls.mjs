import { hasAdminAccess } from './access.mjs';

export const staffPortal = '/internal/staff';
export const adminPortal = '/internal/admin';
export const portalHome = identity => hasAdminAccess(identity) ? adminPortal : staffPortal;

export function renderSessionControl(markup, identity) {
  const control = identity
    ? '<form method="post" action="/internal/staff/logout" target="_top"><button class="session-logout" type="submit">Keluar</button></form>'
    : '';
  const label = hasAdminAccess(identity) ? 'Portal Super Admin' : 'Portal Staf';
  return markup.replace('<!-- session-control -->', control)
    .replace('<!-- portal-link -->', `<a href="${portalHome(identity)}">${label}</a>`);
}

export function portalResponse(markup, identity, path) {
  const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
  if (identity && portalHome(identity) !== path) {
    return new Response(null, { status: 302, headers: { ...headers, location: portalHome(identity) } });
  }
  return new Response(renderSessionControl(markup, identity), { headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } });
}
