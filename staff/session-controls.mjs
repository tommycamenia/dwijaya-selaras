import { isOwner } from './access.mjs';

export const ownerSignOutPath = '/signout-with-chatgpt?return_to=%2Finternal%2Fstaff';

export function renderSessionControl(markup, identity) {
  let control = '';
  if (isOwner(identity)) {
    control = `<a class="session-logout" href="${ownerSignOutPath}" target="_top">Keluar</a>`;
  } else if (identity?.kind === 'staff' || identity?.kind === 'super-admin') {
    control = '<form method="post" action="/internal/staff/logout" target="_top"><button class="session-logout" type="submit">Keluar</button></form>';
  }
  return markup.replace('<!-- session-control -->', control);
}
