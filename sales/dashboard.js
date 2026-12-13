const container = document.querySelector('#requests');
const notice = document.querySelector('#notice');
const search = document.querySelector('#search');
const metrics = document.createElement('p'); metrics.setAttribute('role', 'status');
const agenda = document.createElement('section'); agenda.setAttribute('aria-label', 'Agenda tindak lanjut');
const filter = document.createElement('select'); filter.setAttribute('aria-label', 'Filter status');
for (const [value, label] of Object.entries({ all: 'Semua status', new: 'Baru', processing: 'Diproses', quoted: 'Penawaran', closed: 'Selesai' })) { const o = document.createElement('option'); o.value = value; o.textContent = label; filter.append(o); }
container.before(metrics, agenda, filter);
let requests = [];
const labels = { new: 'Baru', processing: 'Diproses', quoted: 'Penawaran', closed: 'Selesai' };
function element(tag, text) { const node = document.createElement(tag); if (text != null) node.textContent = text; return node; }
function field(label, control) { const wrapper = element('label', label); wrapper.append(control); return wrapper; }
function render() {
  container.replaceChildren();
  const query = search.value.trim().toLocaleLowerCase();
  const due = requests.filter((r) => r.follow_up_date && !r.follow_up_result && !r.outcome).sort((a,b) => a.follow_up_date.localeCompare(b.follow_up_date));
  metrics.textContent = `${requests.length} permintaan · ${requests.filter((r) => r.status === 'new').length} baru · ${requests.filter((r) => r.quote_state === 'sent' && !r.outcome).length} penawaran aktif · ${due.length} agenda`;
  agenda.replaceChildren(element('h2', 'Agenda tindak lanjut'));
  if (!due.length) agenda.append(element('p', 'Belum ada jadwal tindak lanjut.'));
  else { const list = element('ul'); for (const item of due) list.append(element('li', `${item.follow_up_date} · ${item.company || item.name} · ${item.follow_up || 'Tindak lanjut'}`)); agenda.append(list); }
  for (const record of requests.filter((r) => (filter.value === 'all' || r.status === filter.value) && [r.name, r.email, r.message, r.topic, r.company, r.part, r.quote_number].some((x) => String(x || '').toLocaleLowerCase().includes(query)))) {
    const card = element('article');
    card.append(element('h2', record.name), element('small', `${record.created_at} · ${record.id}`));
    const contact = element('p', `${record.email}${record.phone ? ' · ' + record.phone : ''} · ${record.topic}`);
    const message = element('pre', record.message);
    if (record.kind === 'parts') card.append(element('p', `Suku cadang · ${record.company} · ${record.equipment} · ${record.capacity} · ${record.part} × ${record.quantity}${record.serial ? ' · Seri ' + record.serial : ''}`));
    const form = element('form');
    const status = element('select');
    for (const [value, label] of Object.entries(labels)) { const option = element('option', label); option.value = value; option.selected = record.status === value; status.append(option); }
    const assignee = element('input'); assignee.value = record.assignee; assignee.maxLength = 100;
    const follow = element('textarea'); follow.value = record.follow_up; follow.maxLength = 4000; follow.rows = 3;
    const quoteNumber = element('input'); quoteNumber.value = record.quote_number; quoteNumber.maxLength = 50;
    const amount = element('input'); amount.type = 'number'; amount.min = '0'; amount.max = '999999999999'; amount.step = '1'; amount.value = record.quote_amount;
    const quoteNote = element('textarea'); quoteNote.value = record.quote_note; quoteNote.maxLength = 600; quoteNote.rows = 2;
    const quoteState = element('select');
    for (const [value, label] of Object.entries({ none: 'Belum ada', draft: 'Draf', sent: 'Ditandai terkirim' })) { const option = element('option', label); option.value = value; option.selected = record.quote_state === value; quoteState.append(option); }
    const date = element('input'); date.type = 'date'; date.value = record.follow_up_date;
    const result = element('input'); result.value = record.follow_up_result; result.maxLength = 180;
    const outcome = element('select');
    for (const [value, label] of [['', 'Belum ada keputusan'], ['won', 'Diterima'], ['lost', 'Tidak lanjut']]) { const option = element('option', label); option.value = value; option.selected = record.outcome === value; outcome.append(option); }
    const button = element('button', 'Simpan tindak lanjut'); button.type = 'submit';
    const feedback = element('p'); feedback.setAttribute('role', 'status');
    form.append(field('Status', status), field('PIC', assignee), field('Catatan tindak lanjut', follow), element('h3', 'Penawaran dan agenda'), field('Nomor penawaran', quoteNumber), field('Nilai penawaran (Rp)', amount), field('Catatan penawaran', quoteNote), field('Status penawaran', quoteState), element('p', 'Menandai terkirim hanya mencatat status; pengiriman dilakukan di luar dashboard.'), field('Tanggal tindak lanjut', date), field('Hasil tindak lanjut (isi untuk menandai selesai)', result), field('Keputusan pelanggan', outcome), button, feedback);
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
        const workflow = { quote_number: quoteNumber.value, quote_amount: Number(amount.value), quote_note: quoteNote.value, quote_state: quoteState.value, follow_up_date: date.value, follow_up_result: result.value, outcome: outcome.value };
        const response = await fetch(`/api/sales/requests/${encodeURIComponent(record.id)}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: status.value, assignee: assignee.value, follow_up: follow.value, workflow }) });
        if (!response.ok) throw new Error();
        Object.assign(record, { status: status.value, assignee: assignee.value, follow_up: follow.value, ...workflow }); feedback.textContent = 'Tersimpan. Muat ulang untuk melihat riwayat terbaru.';
      } catch { feedback.textContent = 'Tidak dapat menyimpan. Silakan coba lagi.'; } finally { button.disabled = false; }
    });
    card.append(contact, message, form);
    if (record.events?.length) { const history = element('details'); history.append(element('summary', 'Riwayat aktivitas')); const list = element('ul'); for (const item of record.events) list.append(element('li', `${item.created_at} · ${item.description}`)); history.append(list); card.append(history); }
    container.append(card);
  }
}
search.addEventListener('input', render);
filter.addEventListener('change', render);
try {
  const response = await fetch('/api/sales/requests', { cache: 'no-store' });
  if (response.status === 403) notice.textContent = 'Masuk dengan akun sales yang diizinkan untuk melihat permintaan.';
  else if (!response.ok) throw new Error();
  else { requests = (await response.json()).requests; notice.textContent = requests.length ? `${requests.length} permintaan ditampilkan.` : 'Belum ada permintaan.'; render(); }
} catch { notice.textContent = 'Permintaan belum dapat dimuat. Silakan coba lagi.'; }
