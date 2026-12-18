import { execFileSync } from 'node:child_process';
import { cp, mkdir, rm } from 'node:fs/promises';
execFileSync(process.execPath, ['build.mjs'], { stdio: 'inherit', env: { ...process.env, STATIC_OUTPUT_DIR: 'public' } });
await mkdir('public/sales', { recursive: true });
await rm('public/sales/dashboard.html', { force: true });
await Promise.all(['dashboard.js', 'rfq.html', 'rfq.js'].map((file) => cp(`sales/${file}`, `public/sales/${file}`)));
const materialHandling = 'public/internal/material-handling';
await mkdir(materialHandling, { recursive: true });
// Only the authenticated Worker route serves the dashboard HTML.
await rm(`${materialHandling}/index.html`, { force: true });
await Promise.all(['workspace.css', 'workspace.js'].map((file) => cp(`ops/${file}`, `${materialHandling}/${file}`)));
await Promise.all(['staff', 'admin'].map((portal) => mkdir(`public/internal/${portal}`, { recursive: true })));
await Promise.all([
  ...['portal.css', 'portal.js', 'portal-common.js', 'accounts.js'].map((file) => cp(`staff/${file}`, `public/internal/staff/${file}`)),
  cp('staff/admin.js', 'public/internal/admin/admin.js'),
]);
