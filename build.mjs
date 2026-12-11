import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { renderPages } from './render-pages.mjs';

const files = [
  'index.html',
  'styles.css',
  'site.js',
  'contact-config.js',
  'demo/index.html',
  'demo/demo.css',
  'demo/demo.js',
  'assets/industrial-hero.jpg',
  'assets/material-handling.jpg',
  'assets/water-technology.jpg',
];

await Promise.all(['assets', 'demo'].map((directory) => mkdir(
  new URL(`dist/${directory}/`, import.meta.url), { recursive: true },
)));
const home = await readFile(new URL('index.html', import.meta.url), 'utf8');
await Promise.all([
  ...files.map((file) => copyFile(new URL(file, import.meta.url), new URL(`dist/${file}`, import.meta.url))),
  ...renderPages(home).map(([path, html]) => writeFile(new URL(`dist/${path}`, import.meta.url), html)),
  cp(new URL('assets/official/', import.meta.url), new URL('dist/assets/official/', import.meta.url), { recursive: true }),
]);
