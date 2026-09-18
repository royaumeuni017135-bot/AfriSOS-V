const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function main() {
  const masterPath = path.join(__dirname, '../public/branding/afrisos-master-transparent.png');
  const masterBuffer = fs.readFileSync(masterPath);
  
  // 1. Process Dark Theme Master (Transparent exterior + Deep dark interior + Gold & Red intact)
  const { data: rawDark, info } = await sharp(masterBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
    
  const w = info.width;
  const h = info.height;
  
  // 2. Build Light Theme Master
  // Transforms the internal dark background into an elegant warm ivory/creme (#F7F4EC to #EAE5D8)
  // while keeping all gold (#D4AF37, radar arcs, 3D A, Africa map, shield bevels) and red beacon (#FF3B30) intact
  const rawLight = Buffer.from(rawDark);
  
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = rawLight[idx + 3];
      if (a === 0) continue;
      
      const r = rawLight[idx];
      const g = rawLight[idx + 1];
      const b = rawLight[idx + 2];
      
      const maxVal = Math.max(r, g, b);
      const minVal = Math.min(r, g, b);
      const delta = maxVal - minVal;
      
      // Preserve vivid red elements (beacon, exclamation dot, emergency accents)
      const isRed = (r > 130 && g < 80 && b < 80 && r - Math.max(g, b) > 40);
      if (isRed) continue;
      
      // Preserve rich gold / yellow / amber highlights and reflections
      // Gold in this logo has significant red & green with warm tone
      const isGold = (maxVal > 80 && delta > 20 && r > b + 15 && (g > b || r > 140));
      if (isGold) continue;
      
      // Preserve white/bright specular highlights on gold
      const isBrightWhite = (r > 210 && g > 200 && b > 180 && delta < 20);
      if (isBrightWhite) continue;
      
      // Transform dark internal areas to warm ivory with subtle relief shading
      if (maxVal < 65) {
        // Deep internal dark -> warm ivory #F7F4EC (r:247, g:244, b:236)
        // Shaded grooves -> soft sand #E9E3D4 (r:233, g:227, b:212)
        const t = maxVal / 65; // 0 (deepest) to 1 (near edge/contour)
        const targetR = Math.round(247 - t * 20);
        const targetG = Math.round(244 - t * 24);
        const targetB = Math.round(236 - t * 30);
        
        rawLight[idx] = targetR;
        rawLight[idx + 1] = targetG;
        rawLight[idx + 2] = targetB;
      } else if (maxVal < 110 && delta < 25) {
        // Mid-tone neutral dark shadows / edge bevels -> warm golden-taupe contour
        const t = (maxVal - 65) / 45;
        const targetR = Math.round(227 - t * 25);
        const targetG = Math.round(220 - t * 28);
        const targetB = Math.round(206 - t * 35);
        
        rawLight[idx] = targetR;
        rawLight[idx + 1] = targetG;
        rawLight[idx + 2] = targetB;
      }
    }
  }

  // 3. Generate PNG Buffers for both themes
  const darkMasterPng = await sharp(rawDark, { raw: { width: w, height: h, channels: 4 } })
    .resize(1024, 1024, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ quality: 95, compressionLevel: 9 })
    .toBuffer();
    
  const lightMasterPng = await sharp(rawLight, { raw: { width: w, height: h, channels: 4 } })
    .resize(1024, 1024, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ quality: 95, compressionLevel: 9 })
    .toBuffer();

  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol-dark.png'), darkMasterPng);
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol-light.png'), lightMasterPng);
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol-transparent.png'), darkMasterPng);

  // 4. Generate SVG Wrappers (vector container with embedded high-definition base64)
  const darkB64 = darkMasterPng.toString('base64');
  const lightB64 = lightMasterPng.toString('base64');

  const makeSvg = (title, desc, b64) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1024" height="1024" viewBox="0 0 1024 1024" role="img" aria-label="${title}">
  <title>${title}</title>
  <desc>${desc}</desc>
  <image x="0" y="0" width="1024" height="1024" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${b64}" />
</svg>`;

  // Dark Theme SVGs
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol.svg'), makeSvg('AfriSOS Symbol', 'Symbole officiel AfriSOS transparent', darkB64));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-logo.svg'), makeSvg('AfriSOS Logo', 'Logo officiel AfriSOS transparent', darkB64));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-logo-dark.svg'), makeSvg('AfriSOS Logo Dark', 'Logo officiel AfriSOS transparent thème sombre', darkB64));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-master-emblem.svg'), makeSvg('AfriSOS Master Emblem', 'Emblème maître AfriSOS transparent', darkB64));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-master-logo.svg'), makeSvg('AfriSOS Master Logo', 'Logo maître AfriSOS transparent', darkB64));

  // Light Theme SVGs (Ivoire + Blanc + Or)
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-symbol-light.svg'), makeSvg('AfriSOS Symbol Light', 'Symbole officiel AfriSOS transparent thème clair', lightB64));
  fs.writeFileSync(path.join(__dirname, '../public/branding/afrisos-logo-light.svg'), makeSvg('AfriSOS Logo Light', 'Logo officiel AfriSOS transparent thème clair', lightB64));

  // 5. Generate Icons for PWA / Favicon (Multi-resolution transparent)
  const sizes = [16, 32, 48, 64, 128, 192, 512];
  for (const s of sizes) {
    const buf = await sharp(darkMasterPng)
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
  }

  console.log('SUCCESS: Generated perfectly harmonized Light & Dark AfriSOS logos with transparent background!');
}

main().catch(err => {
  console.error('Error generating assets:', err);
  process.exit(1);
});
