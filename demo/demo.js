import { availableStock, nextStock, pilotParts, relatedRequests, resolvePilotPart } from './pilot.mjs';

const content = document.querySelector('#content');
const detail = document.querySelector('#detail');
const toast = document.querySelector('#toast');
const menu = document.querySelector('#menu-button');
const storageKey = 'dwijaya-sales-demo-v1';
const draftKey = 'dwijaya-sales-demo-request-draft';
const stages = {
  new: [copy('Baru'), 'blue'],
  progress: [copy('Diproses'), 'purple'],
  draft: [copy('Draf penawaran'), 'purple'],
  sent: [copy('Penawaran dikirim'), 'amber'],
  won: [copy('Diterima'), 'green'],
  lost: [copy('Tidak lanjut'), 'gray'],
};
const views = {
  dashboard: 'Dashboard', permintaan: copy('Permintaan'), penawaran: copy('Penawaran'),
  'tindak-lanjut': copy('Tindak lanjut'), formulir: copy('Formulir permintaan'),
};
const people = ['Rina Pratama', 'Andi Wijaya', 'Maya Putri'];
const rupiah = new Intl.NumberFormat(demoLocale, { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const shortDate = new Intl.DateTimeFormat(demoLocale, { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat(demoLocale, { day: 'numeric', month: 'long', year: 'numeric' });
const dateTime = new Intl.DateTimeFormat(demoLocale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const monthDate = new Intl.DateTimeFormat(demoLocale, { month: 'short' });
const eventText = {
  request: 'Permintaan masuk dari formulir pelanggan.',
  assigned: 'PIC penjualan ditetapkan ke {owner}.',
  sent: '{number} ditandai terkirim.',
  draft: '{number} disimpan sebagai draf.',
  scheduled: 'Tindak lanjut dijadwalkan pada {date} · {note}',
  completed: 'Tindak lanjut selesai · {result}',
  decision: 'Keputusan pelanggan: {decision}.',
  reserved: '{quantity} unit {sku} dicadangkan untuk RFQ ini.',
  procurement: 'Pengadaan {sku} dicatat dengan estimasi tiba {date}.',
  stockCleared: 'Tindakan stok dibatalkan.',
};

const legacyEvents = [
  [/^PIC penjualan ditetapkan ke (.+)\.$/, 'assigned', ['owner']],
  [/^Penawaran (.+) ditandai terkirim\.$/, 'sent', ['number']],
  [/^(.+) ditandai terkirim\.$/, 'sent', ['number']],
  [/^(.+) disimpan sebagai draf\.$/, 'draft', ['number']],
  [/^Tindak lanjut dijadwalkan pada (.*?) · ([\s\S]*)$/, 'scheduled', ['date', 'note']],
  [/^Tindak lanjut selesai · ([\s\S]*)$/, 'completed', ['result']],
];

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
    const timeline = [{ event: 'request', at: createdAt }];
    if (quote) timeline.unshift({ event: 'sent', details: { number: quote.number }, at: quote.sentAt });
    return {
      id: 108 - index, customer: example.customer, company: example.company,
      email: `pengadaan${index + 1}@example.com`, phone: '', serial: '',
      type: [4, 5, 7].includes(index) ? 'Electric Chain Hoist' : 'Wire Rope Hoist',
      capacity: example.capacity, part: example.part, quantity: 1, description: '',
      owner: example.owner ?? '', createdAt, quote, outcome: example.outcome ?? '',
      followUp: example.activity ? { day: localDay(example.follow), note: example.activity, sample: true, done: false } : null,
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
  toast.textContent = storageAvailable ? message : `${message} ${copy('Perubahan hanya tersimpan selama halaman ini terbuka.')}`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function mutate(action) {
  const apply = () => {
    try {
      const latest = JSON.parse(localStorage.getItem(storageKey));
      if (storageAvailable && Array.isArray(latest)) records = latest;
    } catch { /* Continue with the in-memory records. */ }
    action();
  };
  if (navigator.locks && location.protocol !== 'file:') return navigator.locks.request(storageKey, apply);
  apply();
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
  if (record.followUp.done) return copy('Selesai');
  if (record.outcome) return copy('Ditutup');
  return state(record) === 'sent' ? copy('Terjadwal') : copy('Menunggu penawaran');
}

function followNote(record) {
  const { note, sample } = record.followUp;
  // Earlier releases stored the original text for these preloaded examples.
  const originalSamples = {
    107: 'Konfirmasi jadwal pengadaan',
    105: 'Tanyakan persetujuan penawaran',
    102: 'Cek jadwal keputusan pembelian',
  };
  return sample || (sample === undefined && originalSamples[record.id] === note) ? copy(note) : note;
}

function timelineText(entry) {
  if (!entry.event) {
    if (demoLanguage !== 'en') return entry.text;
    if (entry.text === 'Keputusan pelanggan: diterima.') return copy(eventText.decision, { decision: stages.won[0] });
    if (entry.text === 'Keputusan pelanggan: tidak lanjut.') return copy(eventText.decision, { decision: stages.lost[0] });
    for (const [pattern, event, keys] of legacyEvents) {
      const match = entry.text.match(pattern);
      if (match) {
        const fields = Object.fromEntries(keys.map((key, i) => [key, match[i + 1]]));
        if (fields.date) fields.date = localizeLegacyDate(fields.date);
        return copy(eventText[event], fields);
      }
    }
    return copy(entry.text);
  }

  const fields = { ...entry.details };
  if (fields.day) fields.date = dateLabel(fields.day, longDate);
  if (fields.eta) fields.date = dateLabel(fields.eta, longDate);
  if (fields.outcome) fields.decision = stages[fields.outcome][0].toLowerCase();
  return copy(eventText[entry.event], fields);
}

function localizeLegacyDate(date) {
  const [day, month, year] = date.split(' ');
  const calendar = new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'UTC' });
  const monthIndex = Array.from({ length: 12 }, (_, index) => calendar.format(new Date(Date.UTC(2020, index, 1)))).indexOf(month);
  return monthIndex === -1 ? date : longDate.format(new Date(Number(year), monthIndex, Number(day), 12));
}

function log(record, event, details) {
  const entry = { event, details, at: new Date().toISOString() };
  record.timeline.unshift(entry);
  return timelineText(entry);
}

function matchesView(record) {
  if (view === 'penawaran') return Boolean(record.quote);
  if (view === 'tindak-lanjut') return Boolean(record.followUp);
  return true;
}

function renderRows() {
  const found = records.filter(matchesView).filter((record) => {
    const haystack = [reference(record), record.company, record.customer, record.part, resolvePilotPart(record)?.sku, record.quote?.number].join(' ').toLowerCase();
    return (!status || state(record) === status) && (!search || haystack.includes(search));
  });
  const rows = content.querySelector('#rows');
  const resultCount = content.querySelector('#result-count');
  const visible = view === 'dashboard' ? found.slice(0, 6) : found;
  rows.innerHTML = visible.length ? visible.map((record) => {
    let context = `<strong>${escapeHtml(record.part)}</strong><small>${escapeHtml(copy(record.type))} · ${escapeHtml(copy(record.capacity))}</small>`;
    if (record.stock) context += `<small>${copy(record.stock.kind === 'reserved' ? 'Stok dicadangkan' : 'Dalam pengadaan')}</small>`;
    if (view === 'penawaran') context = `<strong>${escapeHtml(record.quote.number)}</strong><small>${rupiah.format(record.quote.amount)}</small>`;
    if (view === 'tindak-lanjut') context = `<strong>${escapeHtml(followNote(record))}</strong><small>${dateLabel(record.followUp.day)} · ${followLabel(record)}</small>`;
    return `<tr>
      <td><button class="table-link" data-open="${record.id}">${reference(record)}</button><small>${dateLabel(record.createdAt)}</small></td>
      <td><strong>${escapeHtml(record.company)}</strong><small>${escapeHtml(record.customer)}</small></td>
      <td>${context}</td><td>${badge(record)}</td>
      <td class="owner-cell">${record.owner ? `<span class="avatar avatar-small" aria-hidden="true">${escapeHtml(initials(record.owner))}</span> ${escapeHtml(record.owner.split(' ')[0])}` : '—'}</td>
      <td><button class="row-button" data-open="${record.id}" aria-label="${copy('Buka {reference}', { reference: reference(record) })}">›</button></td>
    </tr>`;
  }).join('') : `<tr><td colspan="6" class="empty">${copy('Tidak ada data yang cocok.')}</td></tr>`;
  resultCount.textContent = copy({ penawaran: '{shown} dari {total} penawaran', 'tindak-lanjut': '{shown} dari {total} tindak lanjut' }[view] ?? '{shown} dari {total} permintaan', { shown: visible.length, total: found.length });
}

function renderStats() {
  const outstanding = records.filter((record) => state(record) === 'sent');
  const overdue = agenda().filter((record) => record.followUp.day < localDay()).length;
  const cards = [
    ['▤', 'blue', copy('Permintaan masuk'), records.length, copy('Semua permintaan suku cadang')],
    ['◷', 'amber', copy('Permintaan baru'), records.filter((record) => state(record) === 'new').length, copy('Menunggu penugasan PIC')],
    ['≣', 'purple', copy('Penawaran aktif'), outstanding.length, copy('{amount} nilai penawaran', { amount: rupiah.format(outstanding.reduce((total, record) => total + record.quote.amount, 0)) })],
    ['✓', 'green', copy('Tindak lanjut aktif'), agenda().length, copy('{count} melewati jadwal', { count: overdue })],
  ];
  return `<div class="stats">${cards.map(([icon, color, label, total, caption]) => `<article class="stat panel">
    <div class="stat-head"><span>${label}</span><span class="stat-icon ${color}" aria-hidden="true">${icon}</span></div>
    <strong>${total}</strong><small>${caption}</small>
  </article>`).join('')}</div>`;
}

function renderAgenda() {
  return `<aside class="panel agenda"><div class="panel-heading"><h2>${copy('Agenda tindak lanjut')}</h2><p>${copy('Jadwal penawaran pelanggan')}</p></div>
    <div class="agenda-list">${agenda().slice(0, 4).map((record) => `<button class="agenda-item" data-open="${record.id}">
      <span class="agenda-date"><strong>${record.followUp.day.slice(8)}</strong><small>${dateLabel(record.followUp.day, monthDate)}</small></span>
      <span class="agenda-text"><strong>${escapeHtml(record.company)}</strong><small>${escapeHtml(followNote(record))}</small></span><span class="agenda-caret" aria-hidden="true">›</span>
    </button>`).join('') || `<p class="empty">${copy('Belum ada jadwal aktif.')}</p>`}</div>
    <a class="agenda-link" href="#tindak-lanjut">${copy('Lihat semua tindak lanjut')} <span aria-hidden="true">›</span></a>
  </aside>`;
}

function renderWorkspace() {
  const isDashboard = view === 'dashboard';
  const description = {
    dashboard: copy('Pantau permintaan suku cadang Hyundai Hoist, penawaran, dan jadwal tindak lanjut.'),
    permintaan: copy('Kelola kebutuhan pelanggan dan tetapkan PIC untuk setiap permintaan.'),
    penawaran: copy('Lihat draf, nilai, dan keputusan pelanggan atas penawaran.'),
    'tindak-lanjut': copy('Pantau jadwal, catat hasil kontak, dan selesaikan tindak lanjut.'),
  };
  const column = { penawaran: copy('Penawaran'), 'tindak-lanjut': copy('Jadwal') }[view] ?? copy('Suku cadang');
  const titles = { permintaan: 'Daftar permintaan', penawaran: 'Daftar penawaran', 'tindak-lanjut': 'Daftar tindak lanjut' };
  content.innerHTML = `<div class="page-head"><div><p class="eyebrow">HYUNDAI HOIST · MATERIAL HANDLING</p><h1>${views[view]}</h1><p>${description[view]}</p></div>
    <a class="button button-primary" href="#formulir"><span aria-hidden="true">＋</span> ${copy('Buat permintaan baru')}</a></div>
    ${isDashboard ? renderStats() : ''}
    ${isDashboard ? `<p class="pilot-entry"><a href="#formulir">${copy('Coba dua skenario stok Hyundai Hoist')}</a></p>` : ''}
    <div class="${isDashboard ? 'dashboard-grid' : ''}"><section class="panel queue" aria-labelledby="queue-title">
      <div class="panel-heading queue-heading"><div><h2 id="queue-title">${isDashboard ? copy('Permintaan terbaru') : copy(titles[view])}</h2>
        <p>${isDashboard ? copy('Daftar permintaan dan perkembangan penawaran') : copy('Pilih nomor permintaan untuk membuka detail')}</p></div>${isDashboard ? `<a class="minor-link" href="#permintaan">${copy('Lihat semua')}</a>` : ''}</div>
      <div class="filters"><label class="search"><span aria-hidden="true">⌕</span><input id="search" type="search" aria-label="${copy('Cari permintaan')}" placeholder="${copy('Cari perusahaan, part, atau RFQ')}"></label>
        <select id="status-filter" aria-label="${copy('Filter status')}"><option value="">${copy('Semua status')}</option>${Object.entries(stages).map(([key, [label]]) => `<option value="${key}">${label}</option>`).join('')}</select></div>
      <div class="table-wrap"><table><thead><tr><th>${copy('Permintaan')}</th><th>${copy('Pelanggan')}</th><th>${column}</th><th>Status</th><th>${copy('PIC')}</th><th><span class="visually-hidden">${copy('Aksi')}</span></th></tr></thead><tbody id="rows"></tbody></table></div>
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
    content.querySelector('#pilot-cases').innerHTML = `<h2>${copy('Skenario pilot Hyundai Hoist')}</h2>
      <p>${copy('Pilih contoh untuk mengisi formulir. Part dan stok di bawah bersifat fiktif.')}</p>
      ${pilotParts.map((part) => `<button type="button" class="button button-secondary pilot-case" data-pilot="${part.sku}">
        <span>${copy(part.stock ? 'Skenario stok tersedia' : 'Skenario pesan ke pemasok')}</span>
        <small>${part.name} · ${part.sku}</small></button>`).join('')}
      <p id="pilot-feedback" role="status"></p>`;
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey));
      const form = content.querySelector('#request-form');
      for (const [name, value] of Object.entries(saved ?? {})) {
        const field = form.elements.namedItem(name);
        if (field) field.value = value;
      }
    } catch { /* Session storage can be disabled. */ }
  } else {
    renderWorkspace();
  }
  if (focus) {
    content.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function renderStock(record) {
  const part = resolvePilotPart(record);
  const ready = part ? availableStock(part, records) : 0;
  const stock = record.stock;
  const help = !part ? copy('Part ini belum cocok dengan katalog pilot. Periksa nomor part, tipe, dan kapasitas unit secara manual.')
    : stock?.kind === 'reserved' ? copy('{quantity} unit dicadangkan untuk RFQ ini.', stock)
    : stock?.kind === 'procurement' ? copy('Estimasi tiba {date} untuk {quantity} unit dari pemasok demo.', { ...stock, date: dateLabel(stock.eta, longDate) })
    : ready >= record.quantity ? copy('Stok cukup untuk memenuhi permintaan ini.')
    : copy('Stok belum cukup. Estimasi pengadaan {days} hari kalender.', { days: part.leadDays });
  const action = stock ? 'clear' : ready >= record.quantity ? 'reserve' : 'procure';
  const label = { clear: 'Batalkan tindakan stok', reserve: 'Cadangkan stok', procure: 'Catat pengadaan' }[action];
  return `<section class="detail-section"><h3>${copy('Stok dan pengadaan demo')}</h3>
    ${part ? `<p class="subtle"><strong>${part.sku}</strong> · ${part.name} · ${copy('{count} unit siap jual', { count: ready })}</p>` : ''}
    <p class="subtle">${help}</p>
    ${part && !record.outcome ? `<form id="stock-form" class="field-actions"><button class="button button-secondary" name="action" value="${action}">${copy(label)}</button></form>` : ''}
    </section>`;
}

function renderDetail(record) {
  const quote = record.quote;
  const follow = record.followUp;
  const disabled = record.outcome ? 'disabled' : '';
  const related = relatedRequests(record, records);
  const revisions = record.quoteRevisions ?? [];
  detail.innerHTML = `<div class="detail-header"><div><p class="eyebrow">${reference(record)} · ${dateLabel(record.createdAt, longDate)}</p><h2 id="detail-title">${escapeHtml(record.company)}</h2>${badge(record)}</div><button class="close-button" type="button" data-close aria-label="${copy('Tutup detail')}">×</button></div>
    <div class="detail-body">
      <section class="detail-section"><h3>${copy('Kebutuhan pelanggan')}</h3><dl class="detail-fields">
      <div><dt>${copy('Kontak')}</dt><dd>${escapeHtml(record.customer)}</dd></div><div><dt>Email</dt><dd>${escapeHtml(record.email)}</dd></div>
      ${record.phone ? `<div><dt>${copy('Telepon')}</dt><dd>${escapeHtml(record.phone)}</dd></div>` : ''}
      <div><dt>${copy('Suku cadang')}</dt><dd>${escapeHtml(record.part)} · ${record.quantity} ${demoLanguage === 'en' && record.quantity !== 1 ? 'units' : 'unit'}</dd></div><div><dt>${copy('Tipe dan kapasitas')}</dt><dd>${escapeHtml(copy(record.type))} · ${escapeHtml(copy(record.capacity))}</dd></div>
      <div><dt>${copy('Model / nomor seri')}</dt><dd>${escapeHtml(record.serial || '—')}</dd></div>
      ${record.description ? `<div class="wide"><dt>${copy('Catatan pelanggan')}</dt><dd>${escapeHtml(record.description)}</dd></div>` : ''}</dl>
      <form id="owner-form" class="inline-form"><label>${copy('PIC sales')}<select name="owner" required ${disabled}><option value="">${copy('Pilih PIC')}</option>${people.map((person) => `<option ${person === record.owner ? 'selected' : ''}>${person}</option>`).join('')}</select></label><button class="button button-secondary" ${disabled}>${copy('Simpan PIC')}</button></form></section>
      <section class="detail-section"><h3>${copy('Riwayat permintaan perusahaan')}</h3>
        ${related.length ? `<ul class="pilot-history">${related.map((entry) => `<li><strong>${reference(entry)}</strong> · ${escapeHtml(entry.part)} · ${dateLabel(entry.createdAt)} · ${badge(entry)}</li>`).join('')}</ul>`
          : `<p class="subtle">${copy('Belum ada permintaan lain untuk perusahaan ini.')}</p>`}
      </section>
      ${renderStock(record)}
      <section class="detail-section"><h3>${copy('Penawaran')}</h3>
        ${quote?.sentAt ? `<p class="subtle">${copy('Ditandai terkirim pada {date}.', { date: dateLabel(quote.sentAt, longDate) })}</p>` : `<p class="subtle">${copy('Catat penawaran setelah spesifikasi suku cadang diperiksa.')}</p>`}
        <form class="fields" id="quote-form"><label>${copy('Nomor penawaran')}<input name="number" maxlength="50" required value="${escapeHtml(quote?.number || `QTN-${record.id}`)}" ${disabled}></label>
        <label>${copy('Nilai penawaran (Rp)')}<input name="amount" type="number" min="1" max="999999999999" step="1" required value="${quote?.amount ?? ''}" ${disabled}></label>
        <label class="wide">${copy('Catatan penawaran')}<textarea name="note" maxlength="600" rows="2" ${disabled}>${escapeHtml(quote?.note)}</textarea></label>
        ${record.outcome ? '' : `<div class="field-actions wide"><button class="button button-secondary" name="mode" value="draft">${copy('Simpan draf')}</button><button class="button button-primary" name="mode" value="sent">${quote?.sentAt ? copy('Perbarui penawaran terkirim') : copy('Tandai terkirim')}</button></div>`}</form>
        ${quote?.sentAt && !record.outcome ? `<p class="subtle additional">${copy('Tombol menandai status di demo. Pengiriman penawaran dilakukan di luar demo.')}</p>` : ''}
        ${revisions.length ? `<details class="additional"><summary>${copy('Riwayat revisi penawaran')}</summary>
          <ul class="pilot-history">${revisions.map((revision) => `<li><strong>${escapeHtml(revision.number)}</strong> · ${rupiah.format(revision.amount)} · ${copy(revision.sentAt ? 'Penawaran dikirim' : 'Draf penawaran')}${revision.note ? `<small>${escapeHtml(revision.note)}</small>` : ''}</li>`).join('')}</ul></details>` : ''}
      </section>
      <section class="detail-section"><h3>${copy('Tindak lanjut')}</h3>
        ${!quote?.sentAt ? `<p class="subtle">${copy('Jadwal tersedia setelah penawaran ditandai terkirim.')}</p>` : `
        ${follow?.done ? `<p class="subtle">${copy('Jadwal sebelumnya selesai.')} ${escapeHtml(follow.result || '')}</p>` : ''}
        <form class="fields" id="follow-form"><label>${copy('Tanggal')}<input name="day" type="date" min="${localDay()}" required value="${escapeHtml(follow && !follow.done ? follow.day : '')}" ${disabled}></label>
        <label>${copy('Kegiatan')}<input name="note" maxlength="140" required placeholder="${copy('Contoh: Konfirmasi keputusan')}" value="${escapeHtml(follow && !follow.done ? followNote(record) : '')}" ${disabled}></label>
        ${record.outcome ? '' : `<div class="field-actions wide"><button class="button button-secondary">${copy('Simpan jadwal')}</button></div>`}</form>
        ${follow && !follow.done && !record.outcome ? `<form id="complete-form" class="inline-form additional"><label>${copy('Hasil tindak lanjut')}<input name="result" maxlength="180" required placeholder="${copy('Contoh: Pelanggan meminta revisi harga')}"></label><button class="button button-secondary">${copy('Tandai selesai')}</button></form>` : ''}
        ${record.outcome ? '' : `<form id="outcome-form" class="inline-form additional"><label>${copy('Keputusan pelanggan')}<select name="outcome" required><option value="">${copy('Pilih keputusan')}</option><option value="won">${copy('Penawaran diterima')}</option><option value="lost">${copy('Tidak lanjut')}</option></select></label><button class="button button-secondary">${copy('Simpan keputusan')}</button></form>`}
        `}</section>
      <section class="detail-section"><h3>${copy('Riwayat aktivitas')}</h3><ol class="timeline">${record.timeline.map((entry) => `<li><span>${escapeHtml(timelineText(entry))}</span><small>${dateLabel(entry.at, dateTime)}</small></li>`).join('')}</ol></section>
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
  blank.setCustomValidity(copy('Isi kolom ini.'));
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
  log(record, 'request');
  records.unshift(record);
  try { sessionStorage.removeItem(draftKey); } catch { /* Session storage can be disabled. */ }
  save(copy('Permintaan tercatat di dashboard sales.'));
  updateCount();
  content.innerHTML = `<section class="panel success"><span class="success-icon" aria-hidden="true">✓</span><h1>${copy('Permintaan tercatat')}</h1><p>${copy('Nomor permintaan Anda')} <strong>${reference(record)}</strong>.</p>
    <p>${copy('Dalam demo ini, data muncul langsung di dashboard sales.')}</p><div class="field-actions"><a class="button button-primary" href="#dashboard">${copy('Buka dashboard sales')}</a><button class="button button-secondary" type="button" data-reset-form>${copy('Buat permintaan lagi')}</button></div></section>`;
  content.focus();
}

function updateRecord(form, data, submitter, id) {
  if (id !== activeId) return;
  const record = records.find((entry) => entry.id === id);
  if (!record || record.outcome || !requireText(form, data)) return;
  let event;
  let details;
  switch (form.id) {
    case 'stock-form': {
      const stock = nextStock(record, records, submitter?.value, localDay());
      if (stock === undefined) {
        save(copy('Stok berubah. Periksa ketersediaan terbaru.'));
        renderDetail(record);
        detail.querySelector('[data-close]').focus();
        return;
      }
      record.stock = stock;
      event = !stock ? 'stockCleared' : stock.kind === 'reserved' ? 'reserved' : 'procurement';
      details = stock;
      break;
    }
    case 'owner-form':
      record.owner = data.owner;
      event = 'assigned';
      details = { owner: data.owner };
      break;
    case 'quote-form': {
      const sent = submitter?.value === 'sent';
      const prior = record.quote;
      const amount = Number(data.amount);
      const changed = prior && (prior.number !== data.number || prior.amount !== amount || prior.note !== data.note);
      if (changed) (record.quoteRevisions ??= []).unshift(prior);
      if (prior && !changed && Boolean(prior.sentAt) === sent) return;
      record.quote = { number: data.number, amount, note: data.note, sentAt: sent ? new Date().toISOString() : null };
      event = sent ? 'sent' : 'draft';
      details = { number: data.number };
      break;
    }
    case 'follow-form':
      record.followUp = { day: data.day, note: data.note, sample: false, done: false };
      event = 'scheduled';
      details = { day: data.day, note: data.note };
      break;
    case 'complete-form':
      record.followUp.done = true;
      record.followUp.result = data.result;
      event = 'completed';
      details = { result: data.result };
      break;
    case 'outcome-form':
      record.outcome = data.outcome;
      if (record.outcome === 'lost' && record.stock) {
        record.stock = null;
        log(record, 'stockCleared');
      }
      event = 'decision';
      details = { outcome: data.outcome };
      break;
    default: return;
  }
  save(log(record, event, details));
  if (view !== 'formulir') renderWorkspace();
  updateCount();
  const scroll = detail.querySelector('.detail-body').scrollTop;
  renderDetail(record);
  const updatedBody = detail.querySelector('.detail-body');
  updatedBody.scrollTop = scroll;
  const updatedForm = detail.querySelector(`#${form.id}`);
  (updatedForm?.querySelector('input:not(:disabled), select:not(:disabled), button:not(:disabled)') ?? detail.querySelector('[data-close]')).focus({ preventScroll: true });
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
  const sample = event.target.closest('[data-pilot]');
  if (sample) {
    const part = pilotParts.find((item) => item.sku === sample.dataset.pilot);
    const form = content.querySelector('#request-form');
    const data = { customer: 'Raka Demo', company: 'PT Sentra Baja Logam', email: 'raka@example.test',
      type: part.type, capacity: part.capacity, serial: part.model, quantity: 1, part: part.sku };
    for (const [name, value] of Object.entries(data)) {
      const field = form.elements.namedItem(name);
      field.value = value;
      field.setCustomValidity('');
    }
    content.querySelector('#pilot-feedback').textContent = copy('Formulir terisi. Tinjau data contoh, lalu kirim permintaan.');
  }
});
content.addEventListener('submit', (event) => {
  if (event.target.id !== 'request-form') return;
  event.preventDefault();
  const form = event.target;
  const data = values(form);
  mutate(() => {
    if (form.isConnected) submitRequest(form, data);
  });
});
detail.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const data = values(form);
  const submitter = event.submitter;
  const id = activeId;
  mutate(() => updateRecord(form, data, submitter, id));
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
document.querySelector('[data-language-link]')?.addEventListener('click', () => {
  const request = content.querySelector('#request-form');
  if (!request) return;
  try {
    sessionStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(new FormData(request))));
  } catch { /* Session storage can be disabled. */ }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); menu.focus(); }
});
window.addEventListener('hashchange', () => renderView({ focus: true }));
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey || !event.newValue) return;
  try {
    const latest = JSON.parse(event.newValue);
    if (!Array.isArray(latest)) return;
    records = latest;
    updateCount();
    if (view !== 'formulir' && !detail.open) renderWorkspace();
  } catch { /* Ignore unusable demo data. */ }
});
document.addEventListener('invalid', ({ target: field }) => {
  const validity = field.validity;
  if (validity.customError) return;
  if (validity.valueMissing) field.setCustomValidity(copy('Isi kolom ini.'));
  else if (validity.typeMismatch && field.type === 'email') field.setCustomValidity(copy('Masukkan alamat email yang valid.'));
  else if (validity.rangeUnderflow) field.setCustomValidity(copy('Masukkan nilai minimal {limit}.', { limit: field.min }));
  else if (validity.rangeOverflow) field.setCustomValidity(copy('Masukkan nilai maksimal {limit}.', { limit: field.max }));
  else if (validity.stepMismatch) field.setCustomValidity(copy('Masukkan bilangan bulat.'));
  if (field.validity.customError) {
    field.addEventListener('input', () => field.setCustomValidity(''), { once: true });
  }
}, true);
updateCount();
renderView();
