// Сканирует triggers/ и пишет triggers/index.json
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'triggers');
const icons = fs.readdirSync(dir)
    .filter(f => f.toLowerCase().endsWith('.svg'))
    .map(f => f.replace(/\.svg$/i, ''))
    .sort();

fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(icons, null, 2));
console.log(`✓ triggers/index.json: ${icons.length} иконок`);