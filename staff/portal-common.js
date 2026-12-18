export const $ = id => document.getElementById(id);
export const endpoint = '/api/staff';
export const roles = { sales: 'Sales', warehouse: 'Gudang', purchasing: 'Pembelian', finance: 'Keuangan', manager: 'Pimpinan', 'division-admin': 'Admin Divisi', 'project-service': 'Proyek & Servis' };
export const divisions = { 'material-handling': 'Material Handling', 'water-technology': 'Water Technology', landscape: 'Landscape' };
const errors = {
  invalid_login: 'Email atau password tidak valid, atau password sementara sudah kedaluwarsa.',
  invalid_fields: 'Lengkapi isian dan periksa apakah ada penugasan yang sama.',
  invalid_password: 'Gunakan password baru minimal 15 karakter yang berbeda dari password sementara.',
  too_many_attempts: 'Terlalu banyak percobaan. Coba lagi setelah 15 menit.',
  email_exists: 'Email tersebut sudah terdaftar.',
  forbidden: 'Sesi tidak berlaku atau tindakan ini tidak diizinkan.',
  invalid_admin_credentials: 'Email, password, atau kode pemulihan tidak valid.',
  invalid_admin_password: 'Gunakan minimal 15 karakter. Saat pemulihan, pilih password yang berbeda dari password sebelumnya.',
};
export const notice = message => { $('notice').textContent = message; };
export const desc = assignments => assignments.map(x => roles[x.role] + ' · ' + divisions[x.division]).join(', ');

export function node(tag, content) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  return element;
}

export async function request(action, data = {}) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...data }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(errors[result.error] ?? 'Permintaan belum berhasil.');
  return result;
}

export function bindForm(form, send) {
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
export const onForm = (id, send) => bindForm($(id), send);

export async function readSession() {
  const response = await fetch(endpoint);
  if (response.status === 403) return null;
  if (!response.ok) throw new Error('Portal belum dapat dimuat.');
  return response.json();
}

export function showWorkspaces(user) {
  $('workspaces').hidden = false;
  $('profile').textContent = user.name || user.email;
  $('assignments-summary').textContent = user.superAdmin ? 'Super Admin' : desc(user.assignments);
  $('sales-link').hidden = !user.sales;
  $('mh-link').hidden = !user.materialHandling;
}
