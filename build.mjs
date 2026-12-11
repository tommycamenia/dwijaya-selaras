import { copyFile, mkdir } from 'node:fs/promises';

const files = [
  'index.html',
  'styles.css',
  'site.js',
  'assets/industrial-hero.jpg',
  'assets/material-handling.jpg',
  'assets/water-technology.jpg',
];

await mkdir(new URL('./dist/assets/', import.meta.url), { recursive: true });
await Promise.all(files.map((file) => copyFile(
  new URL(file, import.meta.url),
  new URL(`dist/${file}`, import.meta.url),
)));
