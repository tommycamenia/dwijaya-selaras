const container = document.querySelector('#requests');
const notice = document.querySelector('#notice');
const search = document.querySelector('#search');
let requests = [];
const labels = { new: 'Baru', processing: 'Diproses', quoted: 'Penawaran', closed: 'Selesai' };
function element(tag, text) { const node = document.createElement(tag); if (text != null) node.textContent = text; return node; }
function field(label, control) { const wrapper = element('label', label); wrapper.append(control); return wrapper; }
function render() {
  container.replaceChildren();
  const query = search.value.trim().toLocaleLowerCase();
  for (const record of requests.filter((r) => [r.name, r.email, r.message, r.topic].some((x) => String(x).toLocaleLowerCase().includes(query)))) {
    const card = element('article');
    card.append(element('h2', record.name), element('small', `${record.created_at} · ${record.id}`));
    const contact = element('p', `${record.email}${record.phone ? ' · ' + record.phone : ''} · ${record.topic}`);
    const message = element('pre', record.message);
    const form = element('form');
    const status = element('select');
    for (const [value, label] of Object.entries(labels)) { const option = element('option', label); option.value = value; option.selected = record.status === value; status.append(option); }
    const assignee = element('input'); assignee.value = record.assignee; assignee.maxLength = 100;
    const follow = element('textarea'); follow.value = record.follow_up; follow.maxLength = 4000; follow.rows = 3;
    const button = element('button', 'Simpan tindak lanjut'); button.type = 'submit';
    const feedback = element('p'); feedback.setAttribute('role', 'status');
    form.append(field('Status', status), field('PIC', assignee), field('Catatan tindak lanjut', follow), button, feedback);
    const archive = element('button', 'Arsipkan permintaan'); archive.type = 'button';
    archive.addEventListener('click', async () => {
      if (!window.confirm('Arsipkan permintaan ini? Permintaan tidak lagi muncul di daftar aktif.')) return;
      archive.disabled = true; feedback.textContent = 'Mengarsipkan…';
      try {
        const response = await fetch(`/api/sales/requests/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
        if (!response.ok) throw new Error();
        requests = requests.filter((item) => item.id !== record.id); render();
        notice.textContent = 'Permintaan diarsipkan.';
      } catch { feedback.textContent = 'Tidak dapat mengarsipkan. Silakan coba lagi.'; archive.disabled = false; }
    });
    form.append(archive);
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); button.disabled = true; feedback.textContent = 'Menyimpan…';
      try {
        const response = await fetch(`/api/sales/requests/${encodeURIComponent(record.id)}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: status.value, assignee: assignee.value, follow_up: follow.value }) });
        if (!response.ok) throw new Error();
        Object.assign(record, { status: status.value, assignee: assignee.value, follow_up: follow.value }); feedback.textContent = 'Tersimpan.';
      } catch { feedback.textContent = 'Tidak dapat menyimpan. Silakan coba lagi.'; } finally { button.disabled = false; }
    });
    card.append(contact, message, form); container.append(card);
  }
}
search.addEventListener('input', render);
try {
  const response = await fetch('/api/sales/requests', { cache: 'no-store' });
  if (response.status === 403) notice.textContent = 'Masuk dengan akun sales yang diizinkan untuk melihat permintaan.';
  else if (!response.ok) throw new Error();
  else { requests = (await response.json()).requests; notice.textContent = requests.length ? `${requests.length} permintaan ditampilkan.` : 'Belum ada permintaan.'; render(); }
} catch { notice.textContent = 'Permintaan belum dapat dimuat. Silakan coba lagi.'; }
