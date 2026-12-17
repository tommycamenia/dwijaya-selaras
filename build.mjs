import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { renderPages } from './render-pages.mjs';
import { localizePage } from './localize-pages.mjs';

const files = [
  'styles.css',
  'site.js',
  'contact-config.js',
  'language-switch.js',
  'language-switch.css',
  'assets/industrial-hero.jpg',
  'assets/material-handling.jpg',
  'assets/water-technology.jpg',
];
const output = process.env.STATIC_OUTPUT_DIR || 'dist';
if (!['dist', 'public'].includes(output)) throw new Error('Invalid static output directory');

// Retire old demo files when rebuilding an existing output directory.
await Promise.all(['demo', 'en/demo'].map((directory) => rm(
  new URL(`${output}/${directory}/`, import.meta.url), { recursive: true, force: true },
)));
await Promise.all(['assets', 'en'].map((directory) => mkdir(
  new URL(`${output}/${directory}/`, import.meta.url), { recursive: true },
)));
const home = await readFile(new URL('index.html', import.meta.url), 'utf8');
const pages = [['index.html', home], ...renderPages(home)];
// Preserve the old Wix page addresses when this build is hosted at the domain root.
// Relative targets also work when the site is hosted under a GitHub Pages subpath.
const legacyPaths = {
  'about-us': 'tentang-kami.html',
  'material-handling': 'material-handling.html',
  'hyundai-hoist': 'hyundai-hoist.html',
  'crane-system': 'sistem-crane.html',
  'hyundai-hoist-spare-parts': 'suku-cadang.html',
  'material-handling-catalog': 'katalog-hoist.html',
  'material-handling-gallery': 'galeri-material-handling.html',
  'water-technology': 'water-technology.html',
  'sewage-treatment-plant': 'stp.html',
  'water-treatment-plant': 'wtp.html',
  'waste-water-treatment-plant': 'wwtp.html',
  'water-equipment': 'katalog-peralatan-air.html',
  'water-client': 'klien.html',
  'water-technology-gallery': 'galeri-water-technology.html',
  'contact-us': 'kontak.html',
};
await Promise.all([
  ...files.map((file) => copyFile(new URL(file, import.meta.url), new URL(`${output}/${file}`, import.meta.url))),
  ...pages.flatMap(([path, html]) => ['id', 'en'].map((lang) => {
    const prefix = lang === 'en' ? 'en/' : '';
    return writeFile(new URL(`${output}/${prefix}${path}`, import.meta.url), localizePage(html, path, lang));
  })),
  cp(new URL('assets/official/', import.meta.url), new URL(`${output}/assets/official/`, import.meta.url), { recursive: true }),
]);

await Promise.all(Object.entries(legacyPaths).map(async ([oldPath, target]) => {
  const directory = new URL(`${output}/${oldPath}/`, import.meta.url);
  await mkdir(directory, { recursive: true });
  const destination = `../${target}`;
  await writeFile(new URL('index.html', directory), `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0; url=${destination}"><title>Halaman telah berpindah | Dwijaya Selaras</title></head><body><p>Halaman telah berpindah. <a href="${destination}">Buka halaman baru</a>.</p></body></html>`);
}));

