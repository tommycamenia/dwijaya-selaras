import { english } from './english-copy.mjs';

function translateText(text) {
  const value = text.trim();
  let translated = Object.hasOwn(english, value) ? english[value] : value;
  if (value.endsWith(' | Dwijaya Selaras')) {
    const title = value.slice(0, -' | Dwijaya Selaras'.length);
    translated = `${translateText(title)} | Dwijaya Selaras`;
  } else if (value.endsWith(' (PDF, tab baru)')) {
    const title = value.slice(0, -' (PDF, tab baru)'.length);
    translated = `${translateText(title)} (PDF, new tab)`;
  } else if (value.startsWith('Perbesar foto ')) {
    translated = `Enlarge photo: ${translateText(value.slice('Perbesar foto '.length))}`;
  }
  return value && translated !== value ? text.replace(value, () => translated) : text;
}

function translateMarkup(html) {
  return html.replace(/>([^<>]+)(?=<)|\b(aria-label|alt|placeholder|data-gallery-photo|content)="([^"]*)"/g,
    (match, text, attribute, value) => text === undefined
      ? `${attribute}="${translateText(value)}"`
      : `>${translateText(text)}`);
}

export function localizePage(html, path, lang) {
  const demo = path === 'demo/index.html';
  const englishPage = lang === 'en';
  const alternate = englishPage ? `${demo ? '../../' : '../'}${path}` : `${demo ? '../' : ''}en/${path}`;
  const current = englishPage ? 'EN' : 'ID';
  const other = englishPage ? 'ID' : 'EN';
  const currentLabel = englishPage ? 'English' : 'Bahasa Indonesia';
  const otherLabel = englishPage ? 'Bahasa Indonesia' : 'English';
  const currentOption = `<span aria-current="true" aria-label="${currentLabel}" title="${currentLabel}">${current}</span>`;
  const otherOption = `<a href="${alternate}" data-language-link hreflang="${englishPage ? 'id' : 'en'}" lang="${englishPage ? 'id' : 'en'}" aria-label="${otherLabel}" title="${otherLabel}">${other}</a>`;
  const switcher = `<div class="language-switch" role="group" aria-label="${englishPage ? 'Page language' : 'Bahasa halaman'}">${englishPage ? otherOption + currentOption : currentOption + otherOption}</div>`;

  if (englishPage) {
    html = translateMarkup(html).replace('<html lang="id">', '<html lang="en">');
    html = demo
      ? html.replace(/\b(src|href)="\.\.\/(assets\/|language-switch\.(?:js|css))/g, '$1="../../$2')
        .replace(/\b(src|href)="(demo(?:-copy)?\.(?:js|css))/g, '$1="../../demo/$2')
      : html.replace(/\b(src|href)="(assets\/|styles\.css|site\.js|contact-config\.js|language-switch\.(?:js|css))/g, '$1="../$2')
        .replace('subject=Konsultasi%20Proyek%20Dwijaya%20Selaras', 'subject=Dwijaya%20Selaras%20project%20inquiry');
  }

  return html.replace('<!-- language-switch -->', () => switcher)
    .replace('</head>', () => `  <link rel="alternate" hreflang="${englishPage ? 'id' : 'en'}" href="${alternate}">\n</head>`);
}
