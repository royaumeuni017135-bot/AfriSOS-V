const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function main() {
  const masterPath = path.join(__dirname, '../public/branding/afrisos-master-transparent.png');
  const masterBuffer = fs.readFileSync(masterPath);
  
  // 1. Generate transparent PNG icons in multiple sizes
  const sizes = [16, 32, 48, 64, 128, 192, 512, 1024];
  for (const s of sizes) {
    const buf = await sharp(masterBuffer)
      .resize(s, s, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ quality: 95, compressionLevel: 9 })
      .toBuffer();
      
    if (s === 16) fs.writeFileSync(path.join(__dirname, '../public/icons/favicon-16.png'), buf);
    if (s === 32) {
      fs.writeFileSync(path.join(__dirname, '../public/icons/favicon-32.png'), buf);
      fs.writeFileSync(path.join(__dirname, '../public/icons/favicon.png'), buf);
    }
    if (s === 48) fs.writeFileSync(path.join(__dirname, '../public/icons/favicon-48.png'), buf);
    if (s === 192) {
      fs.writeFileSync(path.join(__dirname, '../public/icons/icon-192.png'), buf);
      fs.writeFileSync(path.join(__dirname, '../public/icons/icon-maskable-192.png'), buf);
    }
    if (s === 512) {
      fs.writeFileSync(path.join(__dirname, '../public/icons/icon-512.png'), buf);
      fs.writeFileSync(path.join(__dirname, '../public/icons/icon-maskable-512.png'), buf);
      fs.writeFileSync(path.join(__dirname, '../public/icons/apple-touch-icon.png'), buf);
    }
    if (s === 1024) {
      fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol-transparent.png'), buf);
      fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-logo-transparent.png'), buf);
    }
  }

  // 2. Read the 1024 base64 PNG
  const symbol1024 = fs.readFileSync(path.join(__dirname, '../public/branding/afrisos-symbol-transparent.png'));
  const b64 = symbol1024.toString('base64');
  
  const makeSvg = (title, desc) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1024" height="1024" viewBox="0 0 1024 1024" role="img" aria-label="${title}">
  <title>${title}</title>
  <desc>${desc}</desc>
  <image x="0" y="0" width="1024" height="1024" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${b64}" />
</svg>`;

  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol.svg'), makeSvg('AfriSOS Symbol', 'Symbole officiel AfriSOS transparent'));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol-light.svg'), makeSvg('AfriSOS Symbol Light', 'Symbole officiel AfriSOS transparent pour thème clair'));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-logo.svg'), makeSvg('AfriSOS Logo', 'Logo officiel AfriSOS transparent'));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-logo-light.svg'), makeSvg('AfriSOS Logo Light', 'Logo officiel AfriSOS transparent pour thème clair'));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-master-emblem.svg'), makeSvg('AfriSOS Master Emblem', 'Emblème maître AfriSOS transparent'));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-master-logo.svg'), makeSvg('AfriSOS Master Logo', 'Logo maître AfriSOS transparent'));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-logo-dark.svg'), makeSvg('AfriSOS Logo Dark', 'Logo officiel AfriSOS transparent'));

  console.log('SUCCESS: All transparent branding SVG and PNG assets created!');
}

main().catch(err => {
  console.error('Error generating assets:', err);
  process.exit(1);
});
