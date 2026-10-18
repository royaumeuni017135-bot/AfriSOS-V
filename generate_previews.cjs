const fs = require('fs');

function makeDegradedPantherPreview() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="prev_panther_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#141118"/>
      <stop offset="70%" stop-color="#0B090E"/>
      <stop offset="100%" stop-color="#030205"/>
    </radialGradient>
    <linearGradient id="prev_panther_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="prev_panther_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
    <filter id="prevBlur_Panther"><feGaussianBlur stdDeviation="1.2"/></filter>
    <pattern id="prevWm_Panther" width="70" height="70" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
      <text x="0" y="35" fill="#D4AF37" fill-opacity="0.35" font-size="7.5" font-family="sans-serif" font-weight="bold">AFRISOS APERCU</text>
    </pattern>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#prev_panther_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.4" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#D4AF37" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#prev_panther_ebony)"/>
  <g filter="url(#prevBlur_Panther)">
    <path d="M22,33 C18,18 34,16 39,27 Z" fill="#2B2B36" stroke="#D4AF37" stroke-width="2.2"/>
    <path d="M78,33 C82,18 66,16 61,27 Z" fill="#2B2B36" stroke="#D4AF37" stroke-width="2.2"/>
    <polygon points="50,21 37,28 50,37" fill="#3A3A48" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="50,21 63,28 50,37" fill="#2B2B36" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="37,28 26,34 36,41 50,37" fill="#2B2B36" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="63,28 74,34 64,41 50,37" fill="#1C1C24" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="26,34 18,46 32,54 36,41" fill="#3A3A48" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="18,46 25,62 38,62 32,54" fill="#2B2B36" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="74,34 82,46 68,54 64,41" fill="#2B2B36" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="82,46 75,62 62,62 68,54" fill="#1C1C24" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="50,37 43,53 50,56" fill="#3A3A48" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="50,37 57,53 50,56" fill="#2B2B36" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="43,53 57,53 50,59" fill="#1C1C24" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="43,59 33,56 40,68 50,65" fill="#3A3A48" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="57,59 67,56 60,68 50,65" fill="#2B2B36" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="41,68 59,68 50,78" fill="#3A3A48" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="46,78 54,78 50,83" fill="#D4AF37"/>
  </g>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#prev_panther_sheen)"/>
  <rect width="100%" height="100%" fill="url(#prevWm_Panther)" pointer-events="none"/>
</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

function makeDegradedCrocodilePreview() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="prev_crocodile_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#14221A"/>
      <stop offset="70%" stop-color="#0C1610"/>
      <stop offset="100%" stop-color="#040805"/>
    </radialGradient>
    <linearGradient id="prev_crocodile_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="prev_crocodile_emeraldLight" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#52B788"/>
      <stop offset="100%" stop-color="#2D6A4F"/>
    </linearGradient>
    <linearGradient id="prev_crocodile_emeraldDark" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2D6A4F"/>
      <stop offset="100%" stop-color="#1B4332"/>
    </linearGradient>
    <linearGradient id="prev_crocodile_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
    <filter id="prevBlur_Crocodile"><feGaussianBlur stdDeviation="1.2"/></filter>
    <pattern id="prevWm_Crocodile" width="70" height="70" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
      <text x="0" y="35" fill="#D4AF37" fill-opacity="0.35" font-size="7.5" font-family="sans-serif" font-weight="bold">AFRISOS APERCU</text>
    </pattern>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#prev_crocodile_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.4" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#52B788" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#prev_crocodile_ebony)"/>
  <g filter="url(#prevBlur_Crocodile)">
    <polygon points="50,15 39,24 50,28" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="50,15 61,24 50,28" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="39,24 28,21 34,31 43,29" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="61,24 72,21 66,31 57,29" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <path d="M28,28 C24,35 34,42 41,37 C39,30 33,27 28,28 Z" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="2"/>
    <path d="M72,28 C76,35 66,42 59,37 C61,30 67,27 72,28 Z" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="2"/>
    <polygon points="50,28 41,37 50,47" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="50,28 59,37 50,47" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="41,37 36,44 43,49 50,47" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="59,37 64,44 57,49 50,47" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="50,47 42,57 50,65" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="50,47 58,57 50,65" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="43,49 36,54 41,64 50,65" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="57,49 64,54 59,64 50,65" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="50,65 42,74 50,80" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="50,65 58,74 50,80" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="41,64 38,71 44,79 50,80" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
    <polygon points="59,64 62,71 56,79 50,80" fill="url(#prev_crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8"/>
    <path d="M43,79 C43,84 57,84 57,79 Z" fill="url(#prev_crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8"/>
  </g>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#prev_crocodile_sheen)"/>
  <rect width="100%" height="100%" fill="url(#prevWm_Crocodile)" pointer-events="none"/>
</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

fs.writeFileSync('panther_preview.txt', makeDegradedPantherPreview());
fs.writeFileSync('crocodile_preview.txt', makeDegradedCrocodilePreview());
console.log("Previews generated successfully!");
