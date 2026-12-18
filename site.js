const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#main-nav');
const compactLayout = window.matchMedia('(max-width: 68rem)');
const language = document.documentElement.lang;
const navigationGroups = [...navigation.querySelectorAll('.nav-group')];

function closeGroups(except) {
  for (const group of navigationGroups) {
    if (group !== except) group.open = false;
  }
}

function setMenuOpen(isOpen) {
  menuButton.setAttribute('aria-expanded', String(isOpen));
  navigation.hidden = compactLayout.matches && !isOpen;
  if (!isOpen) closeGroups();
}

function syncNavigation() {
  menuButton.hidden = !compactLayout.matches;
  setMenuOpen(false);
}

menuButton.addEventListener('click', () => {
  setMenuOpen(menuButton.getAttribute('aria-expanded') === 'false');
});

for (const group of navigationGroups) {
  group.addEventListener('toggle', () => {
    if (group.open) closeGroups(group);
  });
}

document.addEventListener('click', (event) => {
  if (!event.target.closest('.site-header')) closeGroups();
});

document.querySelector('.site-header').addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const group = event.target.closest('.nav-group[open]');
  if (group) {
    closeGroups();
    group.querySelector('summary').focus();
  } else if (menuButton.getAttribute('aria-expanded') === 'true') {
    setMenuOpen(false);
    menuButton.focus();
  }
});

compactLayout.addEventListener('change', syncNavigation);
syncNavigation();

const currentPath = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/');
for (const link of navigation.querySelectorAll('a')) {
  if (new URL(link.href).pathname.replace(/\.html$/, '') === currentPath) {
    link.setAttribute('aria-current', 'page');
  }
}

const whatsappNumber = contactConfig.whatsappNumber.trim();
if (/^[1-9]\d{7,14}$/.test(whatsappNumber)) {
  const chatUrl = new URL(`https://wa.me/${whatsappNumber}`);
  chatUrl.searchParams.set('text', language === 'en' ? contactConfig.whatsappMessageEn : contactConfig.whatsappMessage);
  for (const link of document.querySelectorAll('[data-whatsapp]')) {
    link.href = chatUrl.href;
    link.hidden = false;
  }
}

const catalogSearch = document.querySelector('[data-catalog-search]');
if (catalogSearch) {
  const input = catalogSearch.querySelector('input');
  const catalog = catalogSearch.closest('section');
  const entries = [...catalog.querySelectorAll('[data-catalog-item]')];
  const empty = catalog.querySelector('[data-catalog-empty]');
  catalogSearch.hidden = false;
  input.addEventListener('input', () => {
    const query = input.value.toLocaleLowerCase(language).trim();
    for (const entry of entries) entry.hidden = !entry.textContent.toLocaleLowerCase(language).includes(query);
    empty.hidden = entries.some((entry) => !entry.hidden);
  });
}

const photoDialog = document.querySelector('#photo-dialog');
if (photoDialog) {
  const photo = photoDialog.querySelector('img');
  const caption = photoDialog.querySelector('figcaption');
  for (const link of document.querySelectorAll('[data-gallery-photo]')) {
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      photo.src = link.href;
      caption.textContent = link.dataset.galleryPhoto;
      photoDialog.showModal();
    });
  }
}

const contactForm = document.querySelector('[data-contact-form]');
if (contactForm) {
  const requestedTopic = new URLSearchParams(location.search).get('topic');
  const topic = contactForm.elements.topic;
  const matchingOption = [...topic.options].find((option) => option.value === requestedTopic);
  if (matchingOption) {
    matchingOption.defaultSelected = true;
    topic.value = matchingOption.value;
  }
  contactForm.hidden = false;
  contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(contactForm);
    const status = contactForm.querySelector('[data-contact-status]');
    const button = contactForm.querySelector('button[type="submit"]');
    button.disabled = true;
    status.textContent = language === 'en' ? 'Sending…' : 'Mengirim…';
    try {
      const response = await fetch('https://dwijaya-selaras.workspace-984389.chatgpt.site/api/sales/requests', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(data.entries())),
      });
      if (!response.ok) throw new Error('Request failed');
      const result = await response.json();
      status.textContent = language === 'en' ? `Request received. Reference: ${result.id}` : `Permintaan diterima. Nomor referensi: ${result.id}`;
      contactForm.reset();
    } catch {
      status.textContent = language === 'en' ? 'Could not send your request. Please retry or contact us by phone or email.' : 'Permintaan belum terkirim. Silakan coba lagi atau hubungi kami melalui telepon atau email.';
    } finally { button.disabled = false; }
  });
}
