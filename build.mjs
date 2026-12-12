import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { renderPages } from './render-pages.mjs';
import { localizePage } from './localize-pages.mjs';

const files = [
  'styles.css',
  'site.js',
  'contact-config.js',
  'language-switch.js',
  'language-switch.css',
  'demo/demo.css',
  'demo/demo.js',
  'demo/demo-copy.js',
  'assets/industrial-hero.jpg',
  'assets/material-handling.jpg',
  'assets/water-technology.jpg',
];

await Promise.all(['assets', 'demo', 'en/demo'].map((directory) => mkdir(
  new URL(`dist/${directory}/`, import.meta.url), { recursive: true },
)));
const home = await readFile(new URL('index.html', import.meta.url), 'utf8');
const demo = await readFile(new URL('demo/index.html', import.meta.url), 'utf8');
const pages = [['index.html', home], ...renderPages(home), ['demo/index.html', demo]];
await Promise.all([
  ...files.map((file) => copyFile(new URL(file, import.meta.url), new URL(`dist/${file}`, import.meta.url))),
  ...pages.flatMap(([path, html]) => ['id', 'en'].map((lang) => {
    const prefix = lang === 'en' ? 'en/' : '';
    return writeFile(new URL(`dist/${prefix}${path}`, import.meta.url), localizePage(html, path, lang));
  })),
  cp(new URL('assets/official/', import.meta.url), new URL('dist/assets/official/', import.meta.url), { recursive: true }),
]);
