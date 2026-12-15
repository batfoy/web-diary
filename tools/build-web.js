const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'www');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const files = ['index.html','style.css','script.js','i18n.js','db.js','native.js','cloud.js',
               'purify.min.js','manifest.json','sw.js','icon.svg','icon-192.png','icon-512.png',
               'logo-transparent.png','pages.png'];
const dirs = ['icons','emojis','triggers'];

files.forEach(f => {
  const src = path.join(root, f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(out, f));
});
dirs.forEach(d => {
  const src = path.join(root, d);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(out, d), { recursive: true });
});
fs.readdirSync(root).filter(f => /\.(webp|png)$/i.test(f) && !files.includes(f))
  .forEach(f => fs.copyFileSync(path.join(root, f), path.join(out, f)));

console.log('www собран');