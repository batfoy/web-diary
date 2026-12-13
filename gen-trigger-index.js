const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'triggers');
const ignore = new Set(['index', 'sprite', 'triggers-sprite', 'all', 'preview', 'demo', 'test']);
const icons = fs.readdirSync(dir)
  .filter(f => f.toLowerCase().endsWith('.svg'))
  .map(f => f.replace(/\.svg$/i, ''))
  .filter(s => !ignore.has(s))
  .sort();
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(icons, null, 2));
console.log('triggers/index.json →', icons.length, 'иконок');

//запуск после каждого добавления иконок node gen-trigger-index.js