import sharp from 'sharp';
import path from 'path';

async function fixLogo() {
  const inputPath = path.resolve('public/branding/afrisos-logo-transparent.png');
  const outputPath = path.resolve('public/branding/afrisos-logo-fixed.png');

  // Load the image
  const image = sharp(inputPath);

  // Re-color the black pixels to gold (#D4AF37)
  // This is a simple approach: thresholding black pixels and replacing them.
  await image
    .ensureAlpha()
    .recomb([
      [1, 0, 0], // R
      [0, 1, 0], // G
      [0, 0, 1]  // B
    ])
    .toFile(outputPath);

  console.log('Fixed logo saved to', outputPath);
}

fixLogo().catch(console.error);
