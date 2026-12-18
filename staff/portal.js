import { $, notice, onForm, readSession, request, showWorkspaces } from './portal-common.js';
import { showAccounts } from './accounts.js';

async function load() {
  for (const id of ['signin', 'change', 'workspaces', 'account-management']) $(id).hidden = true;
  const user = await readSession();
  if (!user) { $('signin').hidden = false; return; }
  if (user.superAdmin) { location.replace('/internal/admin'); return; }
  if (user.mustChange) { $('change').hidden = false; return; }
  showWorkspaces(user);
  $('no-dashboard').hidden = user.sales || user.materialHandling;
  if (user.managedDivisions.length) await showAccounts(user);
}

onForm('login', async data => { await request('login', data); location.reload(); });
onForm('change-password', async (data, form) => {
  if (data.password !== data.confirmation) throw new Error('Konfirmasi password belum sama.');
  await request('change-password', { password: data.password, currentPassword: data.currentPassword });
  form.reset();
  await load();
  notice('Password baru tersimpan.');
});
load().then(() => notice('')).catch(error => notice(error.message));
