import { $, bindForm, desc, divisions, endpoint, node, notice, onForm, readSession, request, roles,
  showWorkspaces } from '/internal/staff/portal-common.js';

function choice(name, label, options) {
  const wrapper = node('label', label);
  const input = node('select');
  input.name = name;
  for (const [id, title] of Object.entries(options)) input.append(new Option(title, id));
  wrapper.append(input);
  return wrapper;
}

function addAssignment(group = $('assignments'), selected) {
  if (group.querySelectorAll('.staff-row').length >= 15) return;
  const row = node('div');
  row.className = 'staff-row';
  row.append(choice('role', 'Role', roles), choice('division', 'Divisi', divisions));
  if (selected) {
    row.querySelector('[name="role"]').value = selected.role;
    row.querySelector('[name="division"]').value = selected.division;
  }
  if (group.querySelector('.staff-row')) {
    const remove = node('button', 'Hapus penugasan ini');
    remove.type = 'button';
    remove.addEventListener('click', () => row.remove());
    row.append(remove);
  }
  group.append(row);
}

const readAssignments = group => [...group.querySelectorAll('.staff-row')].map(row => ({
  role: row.querySelector('[name="role"]').value, division: row.querySelector('[name="division"]').value,
}));

async function loadAccounts() {
  const response = await fetch(endpoint + '?view=accounts');
  if (!response.ok) throw new Error('Daftar akun belum dapat dimuat.');
  const { accounts } = await response.json();
  $('accounts').replaceChildren(...(accounts.length ? accounts.map(account => {
    const card = node('article');
    card.className = 'record';
    card.append(node('strong', account.name), node('p', account.email), node('p', desc(account.assignments)));
    const expired = account.temporary_until * 1000 <= Date.now();
    card.append(node('small', !account.active ? 'Nonaktif' : account.must_change
      ? (expired ? 'Password sementara kedaluwarsa' : 'Menunggu ganti password') : 'Aktif'));
    card.append(accountEditor(account));
    return card;
  }) : [node('p', 'Belum ada akun staf.')]));
}

function accountEditor(account) {
  const details = node('details');
  details.append(node('summary', 'Kelola akun ' + account.name));
  const edit = node('form');
  edit.className = 'staff-fields';
  const nameLabel = node('label', 'Nama lengkap');
  const name = Object.assign(node('input'), { name: 'name', value: account.name, maxLength: 120, required: true });
  nameLabel.append(name);
  const active = choice('active', 'Status akun', { active: 'Aktif', disabled: 'Nonaktif' });
  active.querySelector('select').value = account.active ? 'active' : 'disabled';
  const groups = node('fieldset');
  groups.append(node('legend', 'Penugasan'));
  for (const entry of account.assignments) addAssignment(groups, entry);
  const add = Object.assign(node('button', 'Tambah penugasan'), { type: 'button' });
  add.addEventListener('click', () => addAssignment(groups));
  edit.append(nameLabel, active, groups, add, Object.assign(node('button', 'Simpan perubahan'), { type: 'submit' }));
  bindForm(edit, async data => {
    await request('edit', { id: account.id, name: data.name, active: data.active === 'active', assignments: readAssignments(groups) });
    await loadAccounts();
    notice('Perubahan akun tersimpan.');
  });
  const reset = node('form');
  reset.className = 'staff-fields';
  const passwordLabel = node('label', 'Password sementara baru');
  passwordLabel.append(Object.assign(node('input'), { type: 'password', name: 'password', minLength: 15,
    maxLength: 128, required: true, autocomplete: 'new-password' }));
  reset.append(passwordLabel, Object.assign(node('button', 'Reset password staf'), { type: 'submit' }));
  bindForm(reset, async (data, form) => {
    await request('reset', { id: account.id, password: data.password });
    form.reset();
    await loadAccounts();
    notice('Password sementara baru tersimpan. Sesi lama dicabut.');
  });
  details.append(edit, reset);
  return details;
}

async function load() {
  for (const id of ['signin', 'workspaces', 'admin']) $(id).hidden = true;
  const user = await readSession();
  if (!user) { $('signin').hidden = false; return; }
  if (!user.superAdmin) { location.replace('/internal/staff'); return; }
  showWorkspaces(user);
  $('admin').hidden = false;
  await loadAccounts();
}

onForm('admin-recover', async ({ confirmation, ...fields }, form) => {
  if (fields.password !== confirmation) throw new Error('Konfirmasi password belum sama.');
  const result = await request('admin-recover', fields);
  form.reset();
  $('signin').hidden = true;
  $('admin-recovery-codes').replaceChildren(...result.codes.map(code => {
    const item = node('li');
    item.append(node('code', code));
    return item;
  }));
  $('admin-backup').hidden = false;
  $('admin-backup-title').scrollIntoView({ block: 'start' });
});
onForm('admin-login', async data => { await request('admin-login', data); location.reload(); });
$('admin-backup-done').addEventListener('click', () => {
  $('admin-backup').hidden = true;
  $('admin-recovery-codes').replaceChildren();
  load().then(() => notice('Password sudah diganti dan sesi sebelumnya dicabut. Masuk sebagai Super Admin dengan password baru.'))
    .catch(error => notice(error.message));
});

onForm('create', async (data, form) => {
  const assignments = readAssignments($('assignments'));
  await request('create', { name: data.name, email: data.email, password: data.password, assignments });
  form.reset();
  notice('Akun staf terdaftar.');
  await loadAccounts();
});
$('add-assignment').addEventListener('click', () => addAssignment());
addAssignment();
load().then(() => notice('')).catch(error => notice(error.message));
