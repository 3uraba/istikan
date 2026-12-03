// Renders public/icon.svg to the PNG sizes phones need. Run after changing the icon: node scripts/make-icons.mjs
import sharp from 'sharp';
for (const n of [512, 192, 180]) await sharp('public/icon.svg', { density: 300 }).resize(n, n).png().toFile(`public/icon-${n}.png`);
console.log('Icons written.');
