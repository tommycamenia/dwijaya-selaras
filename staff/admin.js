import { $, node, notice, onForm, readSession, request, showWorkspaces } from '/internal/staff/portal-common.js';
import { showAccounts } from '/internal/staff/accounts.js';

async function load() {
  for (const id of ['signin', 'workspaces', 'account-management']) $(id).hidden = true;
  const user = await readSession();
  if (!user) { $('signin').hidden = false; return; }
  if (!user.superAdmin) { location.replace('/internal/staff'); return; }
  showWorkspaces(user);
  await showAccounts(user);
}

let completionMessage;
function showBackupCodes(action, message) {
  onForm(action, async ({ confirmation, ...fields }, form) => {
    if (fields.password !== confirmation) throw new Error('Konfirmasi password belum sama.');
    const result = await request(action, fields);
    form.reset();
    completionMessage = message;
    for (const id of ['signin', 'workspaces', 'account-management']) $(id).hidden = true;
    $('admin-recovery-codes').replaceChildren(...result.codes.map(code => {
      const item = node('li');
      item.append(node('code', code));
      return item;
    }));
    $('admin-backup').hidden = false;
    $('admin-backup-title').scrollIntoView({ block: 'start' });
  });
}
showBackupCodes('admin-create', 'Akun Super Admin baru berhasil dibuat.');
showBackupCodes('admin-recover', 'Password sudah diganti dan sesi akun ini sebelumnya dicabut. Masuk dengan password baru.');
onForm('admin-login', async data => { await request('admin-login', data); location.reload(); });
$('admin-backup-done').addEventListener('click', () => {
  $('admin-backup').hidden = true;
  $('admin-recovery-codes').replaceChildren();
  load().then(() => notice(completionMessage)).catch(error => notice(error.message));
});

load().then(() => notice('')).catch(error => notice(error.message));
