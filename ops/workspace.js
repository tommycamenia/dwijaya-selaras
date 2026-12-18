const $ = id => document.getElementById(id);
const api = '/api/material-handling';
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const displayDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });
const notice = message => { $('notice').textContent = message; };
const labels = {
  item: 'Tambah barang', supplier: 'Tambah pemasok', stock_in: 'Catat barang masuk',
  order: 'Buat pesanan', reserve: 'Reservasi stok', release: 'Lepas reservasi', purchase: 'Buat PO',
  receive: 'Terima barang PO', ship: 'Catat pengiriman', invoice: 'Terbitkan tagihan', payment: 'Catat pembayaran',
};
const errors = {
  forbidden: 'Akun ini tidak diizinkan melakukan tindakan tersebut.',
  mh_item_missing: 'SKU belum terdaftar.', mh_quote_required: 'Penawaran harus berstatus terkirim dan diterima pelanggan.',
  mh_cannot_reserve: 'Jumlah melebihi stok tersedia atau kebutuhan pesanan.',
  mh_cannot_ship: 'Jumlah kiriman melebihi stok yang direservasi.',
  mh_cannot_release: 'Jumlah melebihi stok yang direservasi.',
  mh_cannot_purchase: 'Jumlah PO melebihi kebutuhan yang belum dicakup stok dan PO lain.',
  mh_supplier_missing: 'Pemasok belum terdaftar.', mh_cannot_receive: 'Jumlah melebihi sisa barang pada PO.',
  mh_shipment_required: 'Semua barang harus dikirim sebelum tagihan dibuat.',
  mh_cannot_pay: 'Jumlah pembayaran melebihi sisa tagihan.', mh_duplicate: 'Nomor referensi atau transaksi sudah tercatat.',
  invalid_fields: 'Periksa kolom yang diisi.',
};

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function renderList(id, records, render) {
  $(id).replaceChildren(...(records.length ? records.map(render) : [element('p', 'Belum ada data.')]));
}

function card(title, description, ...actions) {
  const panel = element('article', undefined, { class: 'record' });
  panel.append(element('h3', title), element('p', description), ...actions.filter(Boolean));
  return panel;
}

function control(name, label, type = 'text', attrs = {}) {
  return { name, label, type, attrs };
}
const quantity = max => control('quantity', 'Jumlah', 'number', { min: 1, max, step: 1 });
const reference = label => control('reference', label, 'text', { maxlength: 80 });
const date = label => control('date', label, 'date');
const money = (name, label, max = 999999999999) => control(name, label, 'number', { min: 1, max, step: 1 });
const pick = (name, label, options) => ({ name, label, options });

function actionForm(kind, target, inputs) {
  const details = element('details');
  details.append(element('summary', labels[kind]));
  const form = element('form');
  let lastAttempt;
  for (const field of inputs) {
    const label = element('label', field.label);
    const input = field.options ? element('select') : element('input', undefined, { type: field.type, ...field.attrs });
    input.name = field.name;
    input.required = !field.optional;
    if (field.options) {
      input.append(element('option', 'Pilih…', { value: '' }));
      for (const [value, name] of field.options) input.append(element('option', name, { value }));
    }
    label.append(input);
    form.append(label);
  }
  const button = element('button', labels[kind], { type: 'submit' });
  const status = element('p', undefined, { role: 'status' });
  form.append(button, status);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const field of inputs) if (field.type === 'number') data[field.name] = Number(data[field.name]);
    const actualTarget = target ?? (kind === 'item' ? data.sku.trim().toUpperCase() : '');
    if (kind === 'item') delete data.sku;
    const signature = JSON.stringify([kind, actualTarget, data]);
    if (lastAttempt?.signature !== signature) lastAttempt = { signature, id: crypto.randomUUID() };
    button.disabled = true;
    status.textContent = 'Menyimpan…';
    try {
      const response = await fetch(api, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: lastAttempt.id, kind, target: actualTarget, data }),
      });
      if (!response.ok) {
        const result = await response.json();
        status.textContent = errors[result.error] ?? 'Transaksi belum dapat dicatat.';
        return;
      }
      notice(labels[kind] + ' berhasil disimpan.');
      await load();
    } catch {
      status.textContent = 'Koneksi terputus. Kirim ulang isian yang sama untuk melanjutkan transaksi.';
    } finally {
      button.disabled = false;
    }
  });
  details.append(form);
  return details;
}

function render(data) {
  const { report, month, items = [], suppliers = [], permissions } = data;
  const action = (kind, target, fields) => permissions.owner || permissions.actions.includes(kind)
    ? actionForm(kind, target, fields) : null;
  for (const [section, field] of Object.entries({
    laporan: 'report', penawaran: 'requests', pesanan: 'orders', stok: 'items',
    pembelian: 'purchases', tagihan: 'invoices', aktivitas: 'activity',
  })) {
    $(section).hidden = !Object.hasOwn(data, field);
    document.querySelector(`#workspace nav a[href="#${section}"]`).hidden = $(section).hidden;
  }
  $('month').value = month;
  const metrics = report ? [
    ['Nilai pesanan', rupiah.format(report.orders)], ['Tagihan terbit', rupiah.format(report.billed)],
    ['Pembayaran diterima', rupiah.format(report.collected)], ['Piutang terbuka', rupiah.format(report.receivables)],
    ['Piutang lewat jatuh tempo', rupiah.format(report.overdue)], ['SKU di batas minimum', report.low_stock],
    ['Pesanan belum selesai dikirim', report.open_orders], ['PO belum lengkap', report.open_purchases],
  ] : [];
  $('metrics').replaceChildren(...metrics.map(([name, value]) => {
    const metric = element('div', name, { class: 'metric' });
    metric.append(element('strong', value));
    return metric;
  }));

  $('item-form').replaceChildren(action('item', null, [
    control('sku', 'SKU', 'text', { maxlength: 40, pattern: '[A-Za-z0-9][A-Za-z0-9._\\-]{0,39}' }),
    control('name', 'Nama barang', 'text', { maxlength: 120 }),
    control('minimum', 'Stok minimum', 'number', { min: 0, max: 100000, step: 1, value: 0 }),
  ]) ?? '');
  $('supplier-form').replaceChildren(action('supplier', '', [
    control('name', 'Nama pemasok', 'text', { maxlength: 120 }),
    { ...control('contact', 'Kontak pemasok', 'text', { maxlength: 200 }), optional: true },
  ]) ?? '');
  renderList('requests', data.requests ?? [], row => {
    const ready = row.quote_state === 'sent' && row.outcome === 'won';
    return card(row.company || row.name,
      row.part + ' · ' + row.quantity + ' unit · ' + (ready ? row.quote_number + ' · ' + rupiah.format(row.quote_amount) : 'Menunggu penawaran diterima'),
      ready && items.length ? action('order', row.id, [pick('sku', 'SKU barang', items.map(item => [item.sku, item.sku + ' · ' + item.name]))]) : null);
  });
  const itemBySku = new Map(items.map(item => [item.sku, item]));
  renderList('orders', data.orders ?? [], row => {
    const stock = itemBySku.get(row.sku);
    const missing = row.quantity - row.shipped - row.reserved;
    const reservable = stock ? Math.min(missing, stock.on_hand - stock.reserved, 100000) : 0;
    const procure = Math.min(missing - row.inbound, 100000);
    const done = row.shipped === row.quantity;
    return card(row.quote_number + ' · ' + row.customer,
      row.sku + ' · Dikirim ' + row.shipped + '/' + row.quantity + ' · Reservasi ' + row.reserved + ' · Dalam PO ' + row.inbound,
      reservable > 0 && action('reserve', row.id, [quantity(reservable)]),
      procure > 0 && suppliers.length && action('purchase', row.id, [
        pick('supplier', 'Pemasok', suppliers.map(supplier => [supplier.id, supplier.name])),
        reference('Nomor PO'), quantity(procure), money('unit_cost', 'Harga beli per unit'), date('Estimasi tiba'),
      ]),
      row.reserved > 0 && action('ship', row.id, [quantity(Math.min(row.reserved, 100000)), reference('Nomor surat jalan')]),
      row.reserved > 0 && action('release', row.id, [quantity(Math.min(row.reserved, 100000)), reference('Alasan pelepasan')]),
      done && action('invoice', row.id, [reference('Nomor tagihan'), date('Jatuh tempo')]));
  });
  renderList('items', items, row => card(row.sku + ' · ' + row.name,
    'Fisik ' + row.on_hand + ' · Reservasi ' + row.reserved + ' · Tersedia ' + (row.on_hand - row.reserved) + ' · Minimum ' + row.minimum,
    action('stock_in', row.sku, [quantity(100000), reference('Referensi barang masuk')])));
  renderList('purchases', data.purchases ?? [], row => card(row.reference + ' · ' + row.supplier,
    row.sku + ' · Diterima ' + row.received + '/' + row.quantity + ' · Estimasi ' + row.expected_on +
      (row.unit_cost == null ? '' : ' · ' + rupiah.format(row.unit_cost) + '/unit'),
    row.received < row.quantity && action('receive', row.id, [quantity(Math.min(row.quantity - row.received, 100000)), reference('Referensi penerimaan')])));
  renderList('invoices', data.invoices ?? [], row => card(row.reference + ' · ' + row.customer,
    'Tagihan ' + rupiah.format(row.amount) + ' · Terbayar ' + rupiah.format(row.paid) + ' · Jatuh tempo ' + row.due_on,
    row.paid < row.amount && action('payment', row.id, [money('amount', 'Jumlah dibayar', row.amount - row.paid), reference('Referensi pembayaran')])));
  renderList('activity', data.activity ?? [], row => {
    const info = JSON.parse(row.payload);
    return card(labels[row.kind], [
      info.reference, info.sku || row.target, info.quantity && info.quantity + ' unit',
      info.amount && rupiah.format(info.amount), displayDate.format(new Date(row.created_at)),
    ].filter(Boolean).join(' · '));
  });
}

async function load() {
  try {
    const month = $('month').value;
    const response = await fetch(api + (month ? '?month=' + encodeURIComponent(month) : ''));
    if (response.status === 403) {
      $('workspace').hidden = true;
      $('sign-in').hidden = false;
      notice(errors.forbidden);
      return;
    }
    if (!response.ok) throw new Error();
    render(await response.json());
    $('sign-in').hidden = true;
    $('workspace').hidden = false;
    if ($('notice').textContent === 'Memuat ruang kerja…') notice('');
  } catch {
    notice('Ruang kerja belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.');
  }
}

$('month').addEventListener('change', load);
load();
