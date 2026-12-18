export function renderSessionControl(markup, identity) {
  const control = identity
    ? '<form method="post" action="/internal/staff/logout" target="_top"><button class="session-logout" type="submit">Keluar</button></form>'
    : '';
  return markup.replace('<!-- session-control -->', control);
}
