const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, '_site');
const PUBLIC_DIR = path.join(ROOT, 'public');
const SAMPLE_DIR = path.join(ROOT, 'sample');
const DEMO_DIR = path.join(ROOT, 'demo');

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT_DIR, 'data'), { recursive: true });

fs.cpSync(PUBLIC_DIR, OUT_DIR, { recursive: true });
fs.copyFileSync(path.join(DEMO_DIR, 'demo-shim.js'), path.join(OUT_DIR, 'demo-shim.js'));

for (const fileName of ['guests.json', 'prizes.json', 'info.json']) {
  fs.copyFileSync(path.join(SAMPLE_DIR, fileName), path.join(OUT_DIR, 'data', fileName));
}

const indexPath = path.join(OUT_DIR, 'index.html');
const appScript = '<script src="./app.js"></script>';
const demoScripts = '<script src="./demo-shim.js"></script>\n  <script src="./app.js"></script>';
const html = fs.readFileSync(indexPath, 'utf8');

if (!html.includes(appScript)) {
  throw new Error('找不到 app.js 的 script 標籤，無法注入 Demo shim。');
}

fs.writeFileSync(indexPath, html.replace(appScript, demoScripts), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, '.nojekyll'), '', 'utf8');

console.log(`Demo built at ${OUT_DIR}`);
