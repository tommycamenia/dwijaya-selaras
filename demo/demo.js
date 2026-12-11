const content = document.querySelector('#content');
const detail = document.querySelector('#detail');
const toast = document.querySelector('#toast');
const menu = document.querySelector('#menu-button');
const storageKey = 'dwijaya-sales-demo-v1';
const stages = {
  new: ['Baru', 'blue'],
  progress: ['Diproses', 'purple'],
  draft: ['Draf penawaran', 'purple'],
  sent: ['Penawaran dikirim', 'amber'],
  won: ['Diterima', 'green'],
  lost: ['Tidak lanjut', 'gray'],
};
const views = {
  dashboard: 'Dashboard', permintaan: 'Permintaan', penawaran: 'Penawaran',
  'tindak-lanjut': 'Tindak lanjut', formulir: 'Formulir permintaan',
};
const people = ['Rina Pratama', 'Andi Wijaya', 'Maya Putri'];
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const shortDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const dateTime = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function localDay(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function dateLabel(date, format = shortDate) {
  return format.format(new Date(date.length === 10 ? `${date}T12:00:00` : date));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function seedData() {
  const examples = [
    { company: 'PT Sentra Baja Logam', customer: 'Dimas Prakoso', part: 'Limit switch', capacity: '5 ton', date: -1 },
    { company: 'PT Mitra Kemasan Prima', customer: 'Hana Lestari', part: 'Wire rope assembly', capacity: '10 ton', date: -2, owner: people[0], amount: 8500000, follow: 0, activity: 'Konfirmasi jadwal pengadaan', code: 'MKP' },
    { company: 'PT Griya Beton Industri', customer: 'Bayu Nugraha', part: 'Brake lining', capacity: '3 ton', date: -3, owner: people[1] },
    { company: 'PT Nusa Teknik Persada', customer: 'Ari Rahman', part: 'Hook block', capacity: '5 ton', date: -4, owner: people[2], amount: 4750000, follow: 1, activity: 'Tanyakan persetujuan penawaran', code: 'NTP' },
    { company: 'PT Lintas Karya Sentosa', customer: 'Sinta Permata', part: 'Pendant control', capacity: '2 ton', date: -5 },
    { company: 'PT Cakra Pangan Utama', customer: 'Sari Dewi', part: 'Load chain', capacity: '1 ton', date: -6, owner: people[0], amount: 3250000, outcome: 'won', code: 'CPU' },
    { company: 'PT Bina Mekanika Jaya', customer: 'Reza Pratama', part: 'Geared motor', capacity: '7,5 ton', date: -7, owner: people[1], amount: 12000000, follow: 3, activity: 'Cek jadwal keputusan pembelian', code: 'BMJ' },
    { company: 'PT Aruna Rekayasa', customer: 'Lina Anwar', part: 'Upper hook', capacity: '2 ton', date: -8, owner: people[2] },
  ];

  return examples.map((example, index) => {
    const createdAt = `${localDay(example.date)}T09:30:00`;
    const quote = example.amount ? {
      number: `QTN-${example.code}-001`, amount: example.amount, note: '', sentAt: `${localDay(example.date + 1)}T10:30:00`,
    } : null;
    const timeline = [{ text: 'Permintaan masuk dari formulir pelanggan.', at: createdAt }];
    if (quote) timeline.unshift({ text: `Penawaran ${quote.number} ditandai terkirim.`, at: quote.sentAt });
    return {
      id: 108 - index, customer: example.customer, company: example.company,
      email: `pengadaan${index + 1}@example.com`, phone: '', serial: '',
      type: [4, 5, 7].includes(index) ? 'Electric Chain Hoist' : 'Wire Rope Hoist',
      capacity: example.capacity, part: example.part, quantity: 1, description: '',
      owner: example.owner ?? '', createdAt, quote, outcome: example.outcome ?? '',
      followUp: example.activity ? { day: localDay(example.follow), note: example.activity, done: false } : null,
      timeline,
    };
  });
}

let storageAvailable = true;
let records;
try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  records = Array.isArray(stored) ? stored : seedData();
} catch {
  storageAvailable = false;
  records = seedData();
}

let view = '';
let activeId = null;
let opener = null;
let search = '';
let status = '';
let toastTimer;

function save(message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  toast.textContent = storageAvailable ? message : `${message} Perubahan hanya tersimpan selama halaman ini terbuka.`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function reference(record) { return `RFQ-${String(record.id).padStart(4, '0')}`; }

function state(record) {
  if (record.outcome) return record.outcome;
  if (record.quote?.sentAt) return 'sent';
  if (record.quote) return 'draft';
  return record.owner ? 'progress' : 'new';
}

function badge(record) {
  const [label, color] = stages[state(record)];
  return `<span class="status ${color}">${label}</span>`;
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function agenda() {
  return records.filter((record) => record.followUp && !record.followUp.done && state(record) === 'sent')
    .sort((a, b) => a.followUp.day.localeCompare(b.followUp.day));
}

function followLabel(record) {
  if (record.followUp.done) return 'Selesai';
  if (record.outcome) return 'Ditutup';
  return state(record) === 'sent' ? 'Terjadwal' : 'Menunggu penawaran';
}

function log(record, text) {
  record.timeline.unshift({ text, at: new Date().toISOString() });
}

function matchesView(record) {
  if (view === 'penawaran') return Boolean(record.quote);
  if (view === 'tindak-lanjut') return Boolean(record.followUp);
  return true;
}

function renderRows() {
  const found = records.filter(matchesView).filter((record) => {
    const haystack = [reference(record), record.company, record.customer, record.part, record.quote?.number].join(' ').toLowerCase();
    return (!status || state(record) === status) && (!search || haystack.includes(search));
  });
  const rows = content.querySelector('#rows');
  const resultCount = content.querySelector('#result-count');
  const visible = view === 'dashboard' ? found.slice(0, 6) : found;
  rows.innerHTML = visible.length ? visible.map((record) => {
    let context = `<strong>${escapeHtml(record.part)}</strong><small>${escapeHtml(record.type)} · ${escapeHtml(record.capacity)}</small>`;
    if (view === 'penawaran') context = `<strong>${escapeHtml(record.quote.number)}</strong><small>${rupiah.format(record.quote.amount)}</small>`;
    if (view === 'tindak-lanjut') context = `<strong>${escapeHtml(record.followUp.note)}</strong><small>${dateLabel(record.followUp.day)} · ${followLabel(record)}</small>`;
    return `<tr>
      <td><button class="table-link" data-open="${record.id}">${reference(record)}</button><small>${dateLabel(record.createdAt)}</small></td>
      <td><strong>${escapeHtml(record.company)}</strong><small>${escapeHtml(record.customer)}</small></td>
      <td>${context}</td><td>${badge(record)}</td>
      <td class="owner-cell">${record.owner ? `<span class="avatar avatar-small" aria-hidden="true">${escapeHtml(initials(record.owner))}</span> ${escapeHtml(record.owner.split(' ')[0])}` : '—'}</td>
      <td><button class="row-button" data-open="${record.id}" aria-label="Buka ${reference(record)}">›</button></td>
    </tr>`;
  }).join('') : '<tr><td colspan="6" class="empty">Tidak ada data yang cocok.</td></tr>';
  resultCount.textContent = `${visible.length} dari ${found.length} ${view === 'penawaran' ? 'penawaran' : view === 'tindak-lanjut' ? 'tindak lanjut' : 'permintaan'}`;
}

function renderStats() {
  const outstanding = records.filter((record) => state(record) === 'sent');
  const due = agenda().filter((record) => record.followUp.day <= localDay()).length;
  const cards = [
    ['▤', 'blue', 'Permintaan masuk', records.length, 'Semua permintaan suku cadang'],
    ['◷', 'amber', 'Permintaan baru', records.filter((record) => state(record) === 'new').length, 'Menunggu penugasan PIC'],
    ['≣', 'purple', 'Penawaran aktif', outstanding.length, rupiah.format(outstanding.reduce((total, record) => total + record.quote.amount, 0)) + ' nilai penawaran'],
    ['✓', 'green', 'Tindak lanjut aktif', agenda().length, `${due} jatuh tempo hari ini atau lebih awal`],
  ];
  return `<div class="stats">${cards.map(([icon, color, label, total, caption]) => `<article class="stat panel">
    <div class="stat-head"><span>${label}</span><span class="stat-icon ${color}" aria-hidden="true">${icon}</span></div>
    <strong>${total}</strong><small>${caption}</small>
  </article>`).join('')}</div>`;
}

function renderAgenda() {
  return `<aside class="panel agenda"><div class="panel-heading"><h2>Agenda tindak lanjut</h2><p>Jadwal penawaran pelanggan</p></div>
    <div class="agenda-list">${agenda().slice(0, 4).map((record) => `<button class="agenda-item" data-open="${record.id}">
      <span class="agenda-date"><strong>${record.followUp.day.slice(8)}</strong><small>${dateLabel(record.followUp.day, new Intl.DateTimeFormat('id-ID', { month: 'short' }))}</small></span>
      <span class="agenda-text"><strong>${escapeHtml(record.company)}</strong><small>${escapeHtml(record.followUp.note)}</small></span><span class="agenda-caret" aria-hidden="true">›</span>
    </button>`).join('') || '<p class="empty">Belum ada jadwal aktif.</p>'}</div>
    <a class="agenda-link" href="#tindak-lanjut">Lihat semua tindak lanjut <span aria-hidden="true">›</span></a>
  </aside>`;
}

function renderWorkspace() {
  const isDashboard = view === 'dashboard';
  const description = {
    dashboard: 'Pantau permintaan suku cadang Hyundai Hoist, penawaran, dan jadwal tindak lanjut.',
    permintaan: 'Kelola kebutuhan pelanggan dan tetapkan PIC untuk setiap permintaan.',
    penawaran: 'Lihat draf, nilai, dan keputusan pelanggan atas penawaran.',
    'tindak-lanjut': 'Pantau jadwal, catat hasil kontak, dan selesaikan tindak lanjut.',
  };
  const column = { penawaran: 'Penawaran', 'tindak-lanjut': 'Jadwal' }[view] ?? 'Suku cadang';
  content.innerHTML = `<div class="page-head"><div><p class="eyebrow">HYUNDAI HOIST · MATERIAL HANDLING</p><h1>${views[view]}</h1><p>${description[view]}</p></div>
    <a class="button button-primary" href="#formulir"><span aria-hidden="true">＋</span> Permintaan baru</a></div>
    ${isDashboard ? renderStats() : ''}
    <div class="${isDashboard ? 'dashboard-grid' : ''}"><section class="panel queue" aria-labelledby="queue-title">
      <div class="panel-heading queue-heading"><div><h2 id="queue-title">${isDashboard ? 'Permintaan terbaru' : `Daftar ${views[view].toLowerCase()}`}</h2>
        <p>${isDashboard ? 'Daftar permintaan dan perkembangan penawaran' : 'Pilih nomor permintaan untuk membuka detail'}</p></div>${isDashboard ? '<a class="minor-link" href="#permintaan">Lihat semua</a>' : ''}</div>
      <div class="filters"><label class="search"><span aria-hidden="true">⌕</span><input id="search" type="search" aria-label="Cari permintaan" placeholder="Cari perusahaan, part, atau RFQ"></label>
        <select id="status-filter" aria-label="Filter status"><option value="">Semua status</option>${Object.entries(stages).map(([key, [label]]) => `<option value="${key}">${label}</option>`).join('')}</select></div>
      <div class="table-wrap"><table><thead><tr><th>Permintaan</th><th>Pelanggan</th><th>${column}</th><th>Status</th><th>PIC</th><th><span class="visually-hidden">Aksi</span></th></tr></thead><tbody id="rows"></tbody></table></div>
      <div class="table-footer" id="result-count" aria-live="polite"></div>
    </section>${isDashboard ? renderAgenda() : ''}</div>`;

  content.querySelector('#search').value = search;
  content.querySelector('#status-filter').value = status;
  renderRows();
}

function renderView({ focus = false } = {}) {
  const next = location.hash.slice(1);
  if (detail.open) detail.close();
  if (next !== view) { search = ''; status = ''; }
  view = Object.hasOwn(views, next) ? next : 'dashboard';
  document.querySelector('#breadcrumb').textContent = views[view];
  for (const link of document.querySelectorAll('[data-view]')) {
    if (link.dataset.view === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  setMenu(false);

  if (view === 'formulir') {
    content.replaceChildren(document.querySelector('#request-template').content.cloneNode(true));
  } else {
    renderWorkspace();
  }
  if (focus) {
    content.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function renderDetail(record) {
  const quote = record.quote;
  const follow = record.followUp;
  const disabled = record.outcome ? 'disabled' : '';
  detail.innerHTML = `<div class="detail-header"><div><p class="eyebrow">${reference(record)} · ${dateLabel(record.createdAt, longDate)}</p><h2 id="detail-title">${escapeHtml(record.company)}</h2>${badge(record)}</div><button class="close-button" type="button" data-close aria-label="Tutup detail">×</button></div>
    <div class="detail-body">
      <section class="detail-section"><h3>Kebutuhan pelanggan</h3><dl class="detail-fields">
      <div><dt>Kontak</dt><dd>${escapeHtml(record.customer)}</dd></div><div><dt>Email</dt><dd>${escapeHtml(record.email)}</dd></div>
      ${record.phone ? `<div><dt>Telepon</dt><dd>${escapeHtml(record.phone)}</dd></div>` : ''}
      <div><dt>Suku cadang</dt><dd>${escapeHtml(record.part)} · ${record.quantity} unit</dd></div><div><dt>Tipe dan kapasitas</dt><dd>${escapeHtml(record.type)} · ${escapeHtml(record.capacity)}</dd></div>
      <div><dt>Model / nomor seri</dt><dd>${escapeHtml(record.serial || '—')}</dd></div>
      ${record.description ? `<div class="wide"><dt>Catatan pelanggan</dt><dd>${escapeHtml(record.description)}</dd></div>` : ''}</dl>
      <form id="owner-form" class="inline-form"><label>PIC sales<select name="owner" required ${disabled}><option value="">Pilih PIC</option>${people.map((person) => `<option ${person === record.owner ? 'selected' : ''}>${person}</option>`).join('')}</select></label><button class="button button-secondary" ${disabled}>Simpan PIC</button></form></section>
      <section class="detail-section"><h3>Penawaran</h3>
        ${quote?.sentAt ? `<p class="subtle">Ditandai terkirim pada ${dateLabel(quote.sentAt, longDate)}.</p>` : '<p class="subtle">Catat penawaran setelah spesifikasi suku cadang diperiksa.</p>'}
        <form class="fields" id="quote-form"><label>Nomor penawaran<input name="number" maxlength="50" required value="${escapeHtml(quote?.number || `QTN-${record.id}`)}" ${disabled}></label>
        <label>Nilai penawaran (Rp)<input name="amount" type="number" min="1" max="999999999999" step="1" required value="${quote?.amount ?? ''}" ${disabled}></label>
        <label class="wide">Catatan penawaran<textarea name="note" maxlength="600" rows="2" ${disabled}>${escapeHtml(quote?.note)}</textarea></label>
        ${record.outcome ? '' : `<div class="field-actions wide"><button class="button button-secondary" name="mode" value="draft">Simpan draf</button><button class="button button-primary" name="mode" value="sent">${quote?.sentAt ? 'Perbarui penawaran terkirim' : 'Tandai terkirim'}</button></div>`}</form>
        ${quote?.sentAt && !record.outcome ? '<p class="subtle additional">Tombol menandai status di demo. Pengiriman penawaran dilakukan di luar demo.</p>' : ''}
      </section>
      <section class="detail-section"><h3>Tindak lanjut</h3>
        ${!quote?.sentAt ? '<p class="subtle">Jadwal tersedia setelah penawaran ditandai terkirim.</p>' : `
        ${follow?.done ? `<p class="subtle">Jadwal sebelumnya selesai. ${escapeHtml(follow.result || '')}</p>` : ''}
        <form class="fields" id="follow-form"><label>Tanggal<input name="day" type="date" min="${localDay()}" required value="${escapeHtml(follow && !follow.done ? follow.day : '')}" ${disabled}></label>
        <label>Kegiatan<input name="note" maxlength="140" required placeholder="Contoh: Konfirmasi keputusan" value="${escapeHtml(follow && !follow.done ? follow.note : '')}" ${disabled}></label>
        ${record.outcome ? '' : '<div class="field-actions wide"><button class="button button-secondary">Simpan jadwal</button></div>'}</form>
        ${follow && !follow.done && !record.outcome ? '<form id="complete-form" class="inline-form additional"><label>Hasil tindak lanjut<input name="result" maxlength="180" required placeholder="Contoh: Pelanggan meminta revisi harga"></label><button class="button button-secondary">Tandai selesai</button></form>' : ''}
        ${record.outcome ? '' : '<form id="outcome-form" class="inline-form additional"><label>Keputusan pelanggan<select name="outcome" required><option value="">Pilih keputusan</option><option value="won">Penawaran diterima</option><option value="lost">Tidak lanjut</option></select></label><button class="button button-secondary">Simpan keputusan</button></form>'}
        `}</section>
      <section class="detail-section"><h3>Riwayat aktivitas</h3><ol class="timeline">${record.timeline.map((entry) => `<li><span>${escapeHtml(entry.text)}</span><small>${dateLabel(entry.at, dateTime)}</small></li>`).join('')}</ol></section>
    </div>`;
}

function openRecord(id, button) {
  const record = records.find((entry) => entry.id === id);
  if (!record) return;
  activeId = id;
  opener = button;
  renderDetail(record);
  detail.showModal();
  detail.querySelector('[data-close]').focus();
}

function values(form) {
  return Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()]));
}

function requireText(form, data) {
  const blank = [...form.querySelectorAll('[required]')].find((field) => !data[field.name]);
  if (!blank) return true;
  blank.setCustomValidity('Isi kolom ini.');
  blank.reportValidity();
  blank.addEventListener('input', () => blank.setCustomValidity(''), { once: true });
  return false;
}

function submitRequest(form, data) {
  if (!requireText(form, data)) return;
  const record = {
    ...data, quantity: Number(data.quantity), id: Math.max(100, ...records.map((entry) => entry.id)) + 1,
    createdAt: new Date().toISOString(), owner: '', quote: null, outcome: '', followUp: null, timeline: [],
  };
  log(record, 'Permintaan masuk dari formulir pelanggan.');
  records.unshift(record);
  save('Permintaan tercatat di dashboard sales.');
  updateCount();
  content.innerHTML = `<section class="panel success"><span class="success-icon" aria-hidden="true">✓</span><h1>Permintaan tercatat</h1><p>Nomor permintaan Anda <strong>${reference(record)}</strong>.</p>
    <p>Dalam demo ini, data muncul langsung di dashboard sales.</p><div class="field-actions"><a class="button button-primary" href="#dashboard">Buka dashboard sales</a><button class="button button-secondary" type="button" data-reset-form>Buat permintaan lagi</button></div></section>`;
  content.focus();
}

function updateRecord(form, data, submitter) {
  const record = records.find((entry) => entry.id === activeId);
  if (!record || record.outcome || !requireText(form, data)) return;
  let message;
  switch (form.id) {
    case 'owner-form':
      record.owner = data.owner;
      message = `PIC penjualan ditetapkan ke ${data.owner}.`;
      break;
    case 'quote-form': {
      const sent = submitter?.value === 'sent';
      record.quote = { number: data.number, amount: Number(data.amount), note: data.note, sentAt: sent ? new Date().toISOString() : null };
      message = `${data.number} ${sent ? 'ditandai terkirim' : 'disimpan sebagai draf'}.`;
      break;
    }
    case 'follow-form':
      record.followUp = { day: data.day, note: data.note, done: false };
      message = `Tindak lanjut dijadwalkan pada ${dateLabel(data.day, longDate)} · ${data.note}`;
      break;
    case 'complete-form':
      record.followUp.done = true;
      record.followUp.result = data.result;
      message = `Tindak lanjut selesai · ${data.result}`;
      break;
    case 'outcome-form':
      record.outcome = data.outcome;
      message = `Keputusan pelanggan: ${stages[data.outcome][0].toLowerCase()}.`;
      break;
    default: return;
  }
  log(record, message);
  save(message);
  if (view !== 'formulir') renderWorkspace();
  updateCount();
  const scroll = detail.querySelector('.detail-body').scrollTop;
  renderDetail(record);
  const updatedBody = detail.querySelector('.detail-body');
  updatedBody.scrollTop = scroll;
  const updatedForm = detail.querySelector(`#${form.id}`);
  (updatedForm?.querySelector('input:not(:disabled), select:not(:disabled)') ?? detail.querySelector('[data-close]')).focus({ preventScroll: true });
}

function updateCount() {
  const count = records.filter((record) => state(record) === 'new').length;
  const label = document.querySelector('#new-count');
  label.textContent = count;
  label.hidden = count === 0;
}

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('menu-open', open);
}

content.addEventListener('input', (event) => {
  if (event.target.id === 'search') { search = event.target.value.trim().toLowerCase(); renderRows(); }
});
content.addEventListener('change', (event) => {
  if (event.target.id === 'status-filter') { status = event.target.value; renderRows(); }
});
content.addEventListener('click', (event) => {
  const button = event.target.closest('[data-open]');
  if (button) openRecord(Number(button.dataset.open), button);
  if (event.target.closest('[data-reset-form]')) renderView({ focus: true });
});
content.addEventListener('submit', (event) => {
  if (event.target.id !== 'request-form') return;
  event.preventDefault();
  submitRequest(event.target, values(event.target));
});
detail.addEventListener('submit', (event) => {
  event.preventDefault();
  updateRecord(event.target, values(event.target), event.submitter);
});
detail.addEventListener('click', (event) => {
  if (event.target === detail || event.target.closest('[data-close]')) detail.close();
});
detail.addEventListener('close', () => {
  const replacement = content.querySelector(`[data-open="${activeId}"]`);
  (opener?.isConnected ? opener : replacement ?? content).focus({ preventScroll: true });
  activeId = null;
  opener = null;
});
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
document.querySelector('.sidebar-nav').addEventListener('click', () => setMenu(false));
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  content.focus();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); menu.focus(); }
});
window.addEventListener('hashchange', () => renderView({ focus: true }));
updateCount();
renderView();
