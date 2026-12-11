import { copyFile, mkdir } from 'node:fs/promises';

const files = [
  'index.html',
  'styles.css',
  'site.js',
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
await Promise.all(files.map((file) => copyFile(
  new URL(file, import.meta.url),
  new URL(`dist/${file}`, import.meta.url),
)));
