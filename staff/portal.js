const $ = id => document.getElementById(id);
const endpoint = '/api/staff';
const roles = { sales: 'Sales', warehouse: 'Gudang', purchasing: 'Pembelian', finance: 'Keuangan', manager: 'Pimpinan' };
const divisions = { 'material-handling': 'Material Handling', 'water-technology': 'Water Technology', landscape: 'Landscape' };
const errors = {
  invalid_login: 'Email atau password tidak valid, atau password sementara sudah kedaluwarsa.',
  invalid_fields: 'Lengkapi isian dan periksa apakah ada penugasan yang sama.',
  invalid_password: 'Gunakan password baru minimal 15 karakter yang berbeda dari password sementara.',
  too_many_attempts: 'Terlalu banyak percobaan. Coba lagi setelah 15 menit.',
  email_exists: 'Email tersebut sudah terdaftar.',
  forbidden: 'Sesi tidak berlaku atau tindakan ini tidak diizinkan.',
  invalid_admin_credentials: 'Email, password, atau kode tidak valid. Untuk masuk, gunakan kode autentikator yang belum pernah dipakai.',
  invalid_admin_code: 'Kode dari autentikator baru tidak valid. Periksa pengaturan waktu perangkat.',
  invalid_admin_password: 'Gunakan minimal 15 karakter. Saat pemulihan, pilih password yang berbeda dari password sebelumnya.',
  admin_setup_expired: 'Pengaturan sudah kedaluwarsa. Pilih Batal dan mulai lagi.',
  admin_unavailable: 'Login Super Admin dengan email belum tersedia.',
};
const notice = message => { $('notice').textContent = message; };
const desc = assignments => assignments.map(x => roles[x.role] + ' · ' + divisions[x.division]).join(', ');

function node(tag, content) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  return element;
}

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

async function request(action, data = {}) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...data }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(errors[result.error] ?? 'Permintaan belum berhasil.');
  return result;
}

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
  for (const id of ['signin', 'change', 'workspaces', 'admin']) $(id).hidden = true;
  const response = await fetch(endpoint);
  if (response.status === 403) { $('signin').hidden = false; return; }
  if (!response.ok) throw new Error('Portal belum dapat dimuat.');
  const user = await response.json();
  if (user.mustChange) { $('change').hidden = false; return; }
  $('workspaces').hidden = false;
  $('profile').textContent = user.name || user.email;
  $('assignments-summary').textContent = user.superAdmin ? 'Super Admin' : desc(user.assignments);
  $('sales-link').hidden = !user.sales;
  $('mh-link').hidden = !user.materialHandling;
  $('no-dashboard').hidden = user.sales || user.materialHandling;
  if (user.superAdmin) {
    $('admin').hidden = false;
    $('admin-setup').hidden = !user.adminSetup;
    await loadAccounts();
  }
}

function bindForm(form, send) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    notice('');
    try { await send(Object.fromEntries(new FormData(form)), form); }
    catch (error) { notice(error.message); }
    finally { button.disabled = false; }
  });
}
const onForm = (id, send) => bindForm($(id), send);

let enrollment;

function clearEnrollment() {
  enrollment = undefined;
  $('admin-enrollment').hidden = true;
  $('admin-seed').textContent = '';
  $('admin-recovery-codes').replaceChildren();
  $('admin-finish').reset();
}

function startEnrollment(mode) {
  const action = 'admin-begin-' + mode;
  onForm(action, async (data, form) => {
    const result = await request(action, data);
    form.reset();
    enrollment = { mode, ticket: result.ticket };
    $('admin-seed').textContent = result.seed;
    $('admin-recovery-codes').replaceChildren(...result.codes.map(code => {
      const item = node('li');
      item.append(node('code', code));
      return item;
    }));
    $('signin').hidden = true;
    $('admin').hidden = true;
    $('admin-enrollment').hidden = false;
    $('admin-enrollment').scrollIntoView({ block: 'start' });
  });
}

startEnrollment('setup');
startEnrollment('recovery');
onForm('admin-login', async data => { await request('admin-login', data); location.reload(); });
onForm('admin-finish', async data => {
  if (data.password !== data.confirmation) throw new Error('Konfirmasi password belum sama.');
  const { mode, ticket } = enrollment;
  await request('admin-finish-' + mode, { ticket, password: data.password, code: data.code });
  clearEnrollment();
  await load();
  notice(mode === 'setup'
    ? 'Login Super Admin sudah aktif. Pilih Keluar, lalu masuk dengan email, password, dan kode autentikator berikutnya.'
    : 'Autentikator dan password sudah diganti. Masuk dengan password baru dan kode autentikator berikutnya.');
});
$('admin-cancel').addEventListener('click', () => {
  clearEnrollment();
  load().then(() => notice('')).catch(error => notice(error.message));
});

onForm('login', async data => { await request('login', data); location.reload(); });
onForm('change-password', async (data, form) => {
  if (data.password !== data.confirmation) throw new Error('Konfirmasi password belum sama.');
  await request('change-password', { password: data.password, currentPassword: data.currentPassword });
  form.reset();
  await load();
  notice('Password baru tersimpan.');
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
