import pages from './page-content.mjs';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function renderRelated(page) {
  const items = page.related.map((slug) => {
    const related = pages.find((entry) => entry.slug === slug);
    return `<a class="topic-card topic-link" href="${slug}.html"><h3>${escapeHtml(related.title)}</h3><p>${escapeHtml(related.description)}</p></a>`;
  });
  return `<section class="content-section"><h2>${escapeHtml(page.relatedTitle ?? 'Lihat juga')}</h2><div class="topic-grid">${items.join('')}</div></section>`;
}

function renderFeatures({ title, items }) {
  return `<section class="content-section"><h2>${escapeHtml(title)}</h2><div class="topic-grid">${items.map((item) => `
    <article class="topic-card"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p></article>`).join('')}</div></section>`;
}

function renderDocuments({ id = 'dokumen', title, items }) {
  return `<section class="content-section" id="${id}" aria-labelledby="${id}-title">
    <div class="document-heading"><h2 id="${id}-title">${escapeHtml(title)}</h2>
      <label class="search-docs" data-catalog-search hidden>Cari katalog <input type="search" placeholder="Nama produk atau kapasitas"></label></div>
    <ul class="document-list">${items.map((item, index) => `<li data-catalog-item>
      <a href="${item.href}" target="_blank" rel="noopener noreferrer"${item.photo ? ' class="document-with-photo"' : ''} aria-label="${escapeHtml(`${item.title} (PDF, tab baru)`)}"${item.photo ? ` aria-describedby="${id}-photo-${index}"` : ''}>
        ${item.photo ? `<img id="${id}-photo-${index}" class="document-photo" src="${escapeHtml(item.photo.src)}" alt="${escapeHtml(item.photo.alt)}" width="480" height="280" loading="lazy" decoding="async">` : ''}
        <span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.description)}</small>${item.photo?.caption ? `<small class="document-photo-caption">${escapeHtml(item.photo.caption)}</small>` : ''}</span><span class="file-type" aria-hidden="true">PDF</span>
      </a></li>`).join('')}</ul>
    <p data-catalog-empty role="status" hidden>Tidak ada katalog yang cocok.</p>
  </section>`;
}

const catalogLayouts = {
  'katalog-hoist': {
    filters: [['brochure', 'Brosur produk'], ['parts', 'Katalog suku cadang']],
    category: item => item.description === 'Brosur produk' ? 'brochure' : 'parts',
    placeholder: 'Contoh: 10 ton',
    action: ['Minta penawaran suku cadang', 'https://dwijaya-selaras.workspace-984389.chatgpt.site/sales/rfq.html'],
  },
  'katalog-peralatan-air': {
    filters: [
      ['filter', 'Filtrasi'], ['separation', 'Pengendapan dan pemisahan'],
      ['biological', 'Biologi dan aerasi'], ['chemical', 'Disinfeksi dan dosis'],
      ['control', 'Kontrol dan pengolahan gas'],
    ],
    category: item => ({
      'Filtrasi air': 'filter', Pengendapan: 'separation', Flotasi: 'separation',
      'Pemisahan material terapung': 'separation', 'Pengolahan biologis': 'biological',
      Aerasi: 'biological', Disinfeksi: 'chemical', 'Dosis bahan kimia': 'chemical',
      'Kontrol muka air': 'control', 'Pengolahan gas': 'control',
    })[item.description],
    placeholder: 'Contoh: filter atau UV',
    action: ['Tanyakan peralatan air', 'kontak.html?topic=water-technology#formulir'],
  },
};

const divisionLinks = {
  'material-handling': [
    ['Katalog & Brosur Hoist', 'katalog-hoist.html'], ['Lihat galeri proyek', 'galeri-material-handling.html'],
  ],
  'water-technology': [
    ['Katalog Peralatan Air', 'katalog-peralatan-air.html'], ['Lihat galeri proyek', 'galeri-water-technology.html'],
  ],
  landscape: [
    ['Lihat proyek Landscape', '#proyek'], ['Konsultasikan proyek Landscape', 'kontak.html?topic=landscape#formulir'],
  ],
};

function renderCatalog({ title, items }, { filters, category, placeholder, action }) {
  const choices = [['all', 'Semua'], ...filters];
  return `<section class="content-section product-catalog" id="dokumen" aria-labelledby="dokumen-title">
    <aside class="catalog-filters" aria-label="Filter dokumen" data-catalog-controls hidden>
      <h2>Filter dokumen</h2>
      <div class="catalog-filter-list" aria-label="Jenis dokumen">
        ${choices.map(([key, label]) => `<button type="button" data-doc-filter="${key}" aria-pressed="${key === 'all'}">${escapeHtml(label)}</button>`).join('')}
      </div>
      <label class="search-docs" data-catalog-search hidden>Cari dokumen <input type="search" placeholder="${escapeHtml(placeholder)}"></label>
    </aside>
    <div class="catalog-results">
      <h2 id="dokumen-title">${escapeHtml(title)}</h2>
      <p class="document-count" data-catalog-count role="status"></p>
      <ul class="catalog-document-list">${items.map(item => {
        const { title, description, href, photo } = item;
        return `<li data-catalog-item data-doc-kind="${category(item)}">
        ${photo ? `<img class="document-photo" src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.alt)}" width="480" height="280" loading="lazy" decoding="async">` : ''}
        <div class="hoist-document-body"><p>${escapeHtml(description)}</p><h3>${escapeHtml(title)}</h3>
        ${photo?.caption ? `<small>${escapeHtml(photo.caption)}</small>` : ''}
        <a class="button catalog-pdf" href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(`${title} (PDF, tab baru)`)}">Buka PDF</a></div>
      </li>`; }).join('')}</ul>
      <p data-catalog-empty hidden>Tidak ada katalog yang cocok.</p>
      <a class="text-link catalog-inquiry" href="${escapeHtml(action[1])}">${escapeHtml(action[0])}</a>
    </div>
  </section>`;
}

function renderPhotos({ id, title, type, items }) {
  if (type === 'product') {
    return `<section class="content-section"><h2>${escapeHtml(title)}</h2><div class="topic-grid">${items.map((item) => `
      <article class="topic-card product-card"><img src="${item.src}" alt="" loading="lazy"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p></div></article>`).join('')}</div></section>`;
  }

  return `<section class="content-section"${id ? ` id="${escapeHtml(id)}"` : ''}><h2>${escapeHtml(title)}</h2><div class="gallery-grid">${items.map((item) => `
    <figure class="gallery-card"><a href="${item.src}" data-gallery-photo="${escapeHtml(item.title)}" aria-label="Perbesar foto ${escapeHtml(item.title)}">
      <img src="${item.src}" alt="" loading="lazy"></a><figcaption>${escapeHtml(item.title)}</figcaption></figure>`).join('')}</div>
    <dialog class="photo-dialog" id="photo-dialog" aria-labelledby="photo-title">
      <form method="dialog"><button class="button" aria-label="Tutup foto">Tutup</button></form>
      <figure><img alt=""><figcaption id="photo-title"></figcaption></figure>
    </dialog></section>`;
}

function renderClients(groups) {
  let logoIndex = 0;
  return groups.map((group) => `<section class="content-section client-section"><h2><a href="${group.slug}.html">${escapeHtml(group.title)}</a></h2>
    <ul class="client-grid">${group.names.map((name) => `<li><img src="assets/official/water-client-${++logoIndex}.png" alt="" loading="lazy"><span>${escapeHtml(name)}</span></li>`).join('')}</ul></section>`).join('');
}

function renderPartsInquiry() {
  return `<section class="parts-inquiry" aria-labelledby="parts-inquiry-title">
    <div><h2 id="parts-inquiry-title">Permintaan suku cadang</h2><p id="parts-inquiry-note">Kirim kebutuhan suku cadang kepada tim sales kami.</p></div>
    <a class="button button-primary" href="https://dwijaya-selaras.workspace-984389.chatgpt.site/sales/rfq.html" target="_blank" rel="noopener noreferrer" aria-describedby="parts-inquiry-note">Kirim permintaan suku cadang</a>
  </section>`;
}

function renderContact() {
  return `<section class="content-section contact-page" aria-labelledby="contact-directory">
    <div>
      <h2 id="contact-directory">Informasi kontak</h2>
      <address class="contact-directory">
        <div><strong>Telepon</strong><a href="tel:+622129047345">+62 21 29047345</a></div>
        <div><strong>Faks</strong><span>+62 21 29047346</span></div>
        <div><strong>Email</strong><a href="mailto:dselaras@yahoo.com">dselaras@yahoo.com</a></div>
        <div><strong>Jam operasional</strong><span>Senin–Jumat, 08.00–17.00 WIB</span></div>
        <div><strong>Kantor</strong><span>Gudang Multiguna Alam Sutera T8 No. 35<br>Serpong, Tangerang 15325</span>
          <a href="https://www.google.com/maps/search/?api=1&amp;query=PT%20Dwijaya%20Selaras%20Alam%20Sutera">Lihat di peta</a></div>
      </address>
      <a class="button whatsapp" data-whatsapp hidden target="_blank" rel="noopener noreferrer">Chat WhatsApp</a>
    </div>
    <form class="topic-card contact-form" id="formulir" data-contact-form hidden>
      <h2>Kirim permintaan</h2><p>Permintaan Anda akan masuk ke dashboard sales untuk ditindaklanjuti.</p>
      <label>Nama<input name="name" autocomplete="name" maxlength="80" required></label>
      <label>Email<input type="email" name="email" autocomplete="email" maxlength="120" required></label>
      <label>Telepon<input type="tel" name="phone" autocomplete="tel" maxlength="40"></label>
      <label>Topik<select name="topic"><option value="material-handling">Material Handling</option><option value="water-technology">Water Technology</option><option value="landscape">Landscape</option><option value="general">Informasi umum</option></select></label>
      <label>Pesan<textarea name="message" rows="4" maxlength="4000" required></textarea></label>
      <button type="submit" class="button button-primary">Kirim permintaan</button><p data-contact-status role="status" aria-live="polite"></p>
    </form>
  </section>`;
}

function renderPage(page) {
  const title = escapeHtml(page.title);
  const links = divisionLinks[page.slug];
  const catalog = catalogLayouts[page.slug];
  const trail = page.parent ? `<li><a href="${page.parent.slug}.html">${page.parent.title}</a></li>` : '';
  const picture = page.image ? `<img src="${page.image.src}" alt="${escapeHtml(page.image.alt)}" fetchpriority="high">` : '';
  return `
    <section class="page-hero" aria-labelledby="page-title">
      <div class="shell page-hero-inner${page.image ? ' with-image' : ''}">
        <div>
          <nav class="breadcrumb" aria-label="Jejak navigasi"><ol><li><a href="index.html">Beranda</a></li>${trail}<li aria-current="page">${title}</li></ol></nav>
          <h1 id="page-title">${title}</h1><p>${escapeHtml(page.description)}</p>
          ${links ? `<div class="division-actions">${links.map(([label, href], index) =>
            `<a class="button ${index === 0 ? 'button-primary' : 'button-outline'}" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`).join('')}</div>` : ''}
        </div>${picture}
      </div>
    </section>
    <div class="shell page-content">
      ${page.intro ? `<p class="page-intro">${escapeHtml(page.intro)}</p>` : ''}
      ${page.partsInquiry ? renderPartsInquiry() : ''}
      ${page.documents ? (catalog ? renderCatalog(page.documents, catalog) : renderDocuments(page.documents)) : ''}
      ${page.features ? renderFeatures(page.features) : ''}
      ${page.photos ? renderPhotos(page.photos) : ''}
      ${page.clients ? renderClients(page.clients) : ''}
      ${page.contact ? renderContact() : ''}
      ${page.related ? renderRelated(page) : ''}
      ${page.action ? `<a class="button button-primary" href="${escapeHtml(page.action.href)}">${escapeHtml(page.action.title)}</a>` : ''}
    </div>`;
}

export function renderPages(home) {
  const mainStart = '<main id="main">';
  const mainEnd = '</main>';
  const start = home.indexOf(mainStart);
  const end = home.lastIndexOf(mainEnd);
  if (start < 0 || end <= start) throw new Error('Elemen main di index.html tidak ditemukan.');

  const sharedHeader = home.slice(0, start + mainStart.length);
  const sharedFooter = home.slice(end);
  return pages.map((page) => {
    const style = catalogLayouts[page.slug] ? 'catalog-refresh' : divisionLinks[page.slug] ? 'division-refresh' : '';
    const pageHeader = style
      ? sharedHeader.replace('home-refresh', `${style} page-${page.slug}`)
      : sharedHeader.replace(' class="public-refresh home-refresh"', '')
        .replace('<span>Dwijaya Selaras</span>', '<span>DWIJAYA<span class="brand-second">SELARAS</span></span>')
        .replace('        <a href="index.html">Beranda</a>\n', '');
    const head = pageHeader
      .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(page.title)} | Dwijaya Selaras</title>`)
      .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escapeHtml(page.description)}">`);
    return [`${page.slug}.html`, `${head}${renderPage(page)}\n  ${sharedFooter}`];
  });
}

