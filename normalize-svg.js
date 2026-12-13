const fs = require('fs');
const path = require('path');

const inputDir = './svg-input';    // папка с исходными SVG
const outputDir = './triggers';    // папка с оптимизированными

if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);

fs.readdirSync(inputDir)
  .filter(f => f.endsWith('.svg'))
  .forEach(filename => {
    let svg = fs.readFileSync(path.join(inputDir, filename), 'utf8');
    
    // 1. Извлекаем оригинальный viewBox
    const vbMatch = svg.match(/viewBox="([^"]+)"/);
    let vb = vbMatch ? vbMatch[1].split(/\s+/).map(Number) : [0, 0, 512, 512];
    
    // 2. Если viewBox не 544×544 с отступами, пересчитываем
    if (vb[2] !== 512 || vb[3] !== 512) {
      const scale = 512 / Math.max(vb[2], vb[3]);
      const tx = (512 - vb[2] * scale) / 2 - vb[0] * scale;
      const ty = (512 - vb[3] * scale) / 2 - vb[1] * scale;
      
      // Оборачиваем содержимое в <g> с трансформацией
      const bodyMatch = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
      if (bodyMatch) {
        const body = bodyMatch[1];
        svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 544 544" width="120" height="120" fill="none">
  <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})">
    ${body}
  </g>
</svg>`;
      }
    } else {
      // Просто заменяем viewBox
      svg = svg.replace(/viewBox="[^"]+"/, 'viewBox="-16 -16 544 544"');
    }
    
    // 3. Заменяем все цвета на #000000
    svg = svg
      .replace(/fill="(?!none)[^"]+"/g, 'fill="#000000"')
      .replace(/stroke="(?!none)[^"]+"/g, 'stroke="#000000"')
      .replace(/stop-color="[^"]+"/g, 'stop-color="#000000"');
    
    // 4. Удаляем ненужные атрибуты
    svg = svg
      .replace(/\s*id="[^"]*"/g, '')
      .replace(/\s*class="[^"]*"/g, '')
      .replace(/\s*xmlns:xlink="[^"]*"/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<\?xml[^>]*\?>/g, '')
      .replace(/<!DOCTYPE[^>]*>/g, '');
    
    // 5. Добавляем width/height если нет
    if (!svg.includes('width="')) {
      svg = svg.replace(/<svg/, '<svg width="120" height="120"');
    }
    
    // 6. Сохраняем
    const outName = filename.toLowerCase().replace(/\s+/g, '-');
    fs.writeFileSync(path.join(outputDir, outName), svg);
    console.log(`✓ ${filename} → ${outName}`);
  });

console.log('\nГотово! Проверьте папку', outputDir);