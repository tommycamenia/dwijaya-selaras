import { execFileSync } from 'node:child_process';
import { cp, mkdir } from 'node:fs/promises';
execFileSync(process.execPath, ['build.mjs'], { stdio: 'inherit', env: { ...process.env, STATIC_OUTPUT_DIR: 'public' } });
await mkdir('public/sales', { recursive: true });
await Promise.all(['dashboard.html', 'dashboard.js', 'rfq.html', 'rfq.js'].map((file) => cp(`sales/${file}`, `public/sales/${file}`)));
