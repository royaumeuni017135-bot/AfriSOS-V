const fs = require('fs');

const PANTHER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-panther</desc>
  <defs>
    <radialGradient id="Panther_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#141118"/>
      <stop offset="70%" stop-color="#0B090E"/>
      <stop offset="100%" stop-color="#030205"/>
    </radialGradient>
    <linearGradient id="Panther_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Panther_yellowEye" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF475"/>
      <stop offset="50%" stop-color="#FFD60A"/>
      <stop offset="100%" stop-color="#E5B800"/>
    </linearGradient>
    <linearGradient id="Panther_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <!-- Bague dorée r=48 et médaillon ébène -->
  <circle cx="50" cy="50" r="48" fill="url(#Panther_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.4" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#D4AF37" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Panther_ebony)"/>
  <!-- Oreilles rondes pleines de panthère (arêtes or >= 2) -->
  <path d="M22,33 C18,18 34,16 39,27 Z" fill="#2B2B36" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M26,30 C24,21 34,20 36,26 Z" fill="#1C1C24" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <path d="M78,33 C82,18 66,16 61,27 Z" fill="#2B2B36" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M74,30 C76,21 66,20 64,26 Z" fill="#1C1C24" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Crâne et pommettes en surfaces pleines (#2B2B36, #3A3A48, #1C1C24, arêtes dorées >= 2) -->
  <polygon points="50,21 37,28 50,37" fill="#3A3A48" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="50,21 63,28 50,37" fill="#2B2B36" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="37,28 26,34 36,41 50,37" fill="#2B2B36" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="63,28 74,34 64,41 50,37" fill="#1C1C24" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Joues larges arrondies en surfaces pleines -->
  <polygon points="26,34 18,46 32,54 36,41" fill="#3A3A48" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="18,46 25,62 38,62 32,54" fill="#2B2B36" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="74,34 82,46 68,54 64,41" fill="#2B2B36" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="82,46 75,62 62,62 68,54" fill="#1C1C24" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Grands yeux jaune vif #FFD60A avec pupille verticale noire -->
  <polygon points="34,39 46,42 36,47" fill="url(#Panther_yellowEye)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="66,39 54,42 64,47" fill="url(#Panther_yellowEye)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <ellipse cx="40.5" cy="42.8" rx="1.5" ry="3.6" fill="#050505"/>
  <ellipse cx="59.5" cy="42.8" rx="1.5" ry="3.6" fill="#050505"/>
  <circle cx="42" cy="41.2" r="1.1" fill="#FFFFFF"/>
  <circle cx="58" cy="41.2" r="1.1" fill="#FFFFFF"/>
  <!-- Chanfrein et museau large en surfaces pleines -->
  <polygon points="50,37 43,53 50,56" fill="#3A3A48" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="50,37 57,53 50,56" fill="#2B2B36" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Truffe large ébène & or -->
  <polygon points="43,53 57,53 50,59" fill="#1C1C24" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Babines larges puissantes -->
  <polygon points="43,59 33,56 40,68 50,65" fill="#3A3A48" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="57,59 67,56 60,68 50,65" fill="#2B2B36" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Menton géométrique plein -->
  <polygon points="41,68 59,68 50,78" fill="#3A3A48" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="46,78 54,78 50,83" fill="#D4AF37" stroke="#2B1E09" stroke-width="1.5"/>
  <!-- Reflet dégradé -->
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Panther_sheen)"/>
</svg>`;

const CROCODILE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-crocodile</desc>
  <defs>
    <radialGradient id="Crocodile_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#14221A"/>
      <stop offset="70%" stop-color="#0C1610"/>
      <stop offset="100%" stop-color="#040805"/>
    </radialGradient>
    <linearGradient id="Crocodile_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Crocodile_emeraldLight" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#52B788"/>
      <stop offset="100%" stop-color="#2D6A4F"/>
    </linearGradient>
    <linearGradient id="Crocodile_emeraldDark" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2D6A4F"/>
      <stop offset="100%" stop-color="#1B4332"/>
    </linearGradient>
    <linearGradient id="Crocodile_eye" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFE885"/>
      <stop offset="60%" stop-color="#FFB703"/>
      <stop offset="100%" stop-color="#D48B00"/>
    </linearGradient>
    <linearGradient id="Crocodile_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <!-- Bague dorée r=48 et médaillon ébène -->
  <circle cx="50" cy="50" r="48" fill="url(#Crocodile_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.4" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#52B788" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Crocodile_ebony)"/>
  <!-- Rangées de dents ivoire dépassant sur les deux côtés de la mâchoire (traits >= 1.5) -->
  <path d="M36,44 L30,48 L37,49 Z M36,52 L29,56 L37,58 Z M37,60 L31,64 L38,66 Z M39,68 L33,72 L40,74 Z M42,75 L37,79 L43,80 Z" fill="#FFFFFF" stroke="#AA8232" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M64,44 L70,48 L63,49 Z M64,52 L71,56 L63,58 Z M63,60 L69,64 L62,66 Z M61,68 L67,72 L60,74 Z M58,75 L63,79 L57,80 Z" fill="#FFFFFF" stroke="#AA8232" stroke-width="1.5" stroke-linejoin="round"/>
  <!-- Crâne arrière et écailles nucales -->
  <polygon points="50,15 39,24 50,28" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="50,15 61,24 50,28" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="39,24 28,21 34,31 43,29" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="61,24 72,21 66,31 57,29" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <!-- Deux bosses orbitales surélevées en haut -->
  <path d="M28,28 C24,35 34,42 41,37 C39,30 33,27 28,28 Z" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <path d="M72,28 C76,35 66,42 59,37 C61,30 67,27 72,28 Z" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Deux yeux surélevés sur les bosses (or ambré avec pupille fendue) -->
  <ellipse cx="34" cy="34" rx="4.5" ry="3.8" fill="url(#Crocodile_eye)" stroke="#D4AF37" stroke-width="1.6"/>
  <line x1="34" y1="30.5" x2="34" y2="37.5" stroke="#040805" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="35" cy="33" r="1" fill="#FFFFFF"/>
  <ellipse cx="66" cy="34" rx="4.5" ry="3.8" fill="url(#Crocodile_eye)" stroke="#D4AF37" stroke-width="1.6"/>
  <line x1="66" y1="30.5" x2="66" y2="37.5" stroke="#040805" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="67" cy="33" r="1" fill="#FFFFFF"/>
  <!-- Long museau plat vu de dessus (y=37 à y=84, facettes émeraudes et arêtes dorées >= 1.8) -->
  <polygon points="50,28 41,37 50,47" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="50,28 59,37 50,47" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="41,37 36,44 43,49 50,47" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="59,37 64,44 57,49 50,47" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <!-- Étage milieu du museau plat -->
  <polygon points="50,47 42,57 50,65" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="50,47 58,57 50,65" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="43,49 36,54 41,64 50,65" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="57,49 64,54 59,64 50,65" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <!-- Étage avant : spatule nasale -->
  <polygon points="50,65 42,74 50,80" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="50,65 58,74 50,80" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="41,64 38,71 44,79 50,80" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="59,64 62,71 56,79 50,80" fill="url(#Crocodile_emeraldLight)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <!-- Bout du museau arrondi avec deux narines bien visibles -->
  <path d="M43,79 C43,84 57,84 57,79 Z" fill="url(#Crocodile_emeraldDark)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <circle cx="46.5" cy="80.5" r="2.2" fill="#060C08" stroke="#D4AF37" stroke-width="1.5"/>
  <circle cx="53.5" cy="80.5" r="2.2" fill="#060C08" stroke="#D4AF37" stroke-width="1.5"/>
  <!-- Reflet dégradé -->
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Crocodile_sheen)"/>
</svg>`;

console.log("Panther full size:", Buffer.byteLength(PANTHER_SVG), "bytes");
console.log("Crocodile full size:", Buffer.byteLength(CROCODILE_SVG), "bytes");

const cleanPanther = PANTHER_SVG.replace(/<desc>.*?<\/desc>\s*/, '');
const cleanCrocodile = CROCODILE_SVG.replace(/<desc>.*?<\/desc>\s*/, '');

console.log("Panther clean size:", Buffer.byteLength(cleanPanther), "bytes");
console.log("Crocodile clean size:", Buffer.byteLength(cleanCrocodile), "bytes");
