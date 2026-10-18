/**
 * Premium Avatar Assets (SERVER-ONLY)
 * Ce fichier est strictement réservé au backend / scripts d'administration.
 * Il ne doit JAMAIS être importé par le code client sous src/.
 */

export interface PremiumAvatarAsset {
  id: string;
  name: string;
  category: string;
  rarity: 'RARE' | 'EPIQUE' | 'LEGENDAIRE';
  priceTokens: number;
  description: string;
  accent: string;
  svg: string;
}

// 1. LION (Majestueux) - Existant, refactorisé avec préfixe Lion_
export const LION_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-lion</desc>
  <defs>
    <radialGradient id="Lion_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1F1A14"/>
      <stop offset="70%" stop-color="#120F0C"/>
      <stop offset="100%" stop-color="#080605"/>
    </radialGradient>
    <linearGradient id="Lion_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="30%" stop-color="#D4AF37"/>
      <stop offset="70%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#543D0C"/>
    </linearGradient>
    <linearGradient id="Lion_innerGold" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#AA7A1E"/>
      <stop offset="50%" stop-color="#F3E5AB"/>
      <stop offset="100%" stop-color="#8C5E0D"/>
    </linearGradient>
    <linearGradient id="Lion_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.35"/>
      <stop offset="40%" stop-color="#FFFFFF" stop-opacity="0.05"/>
      <stop offset="60%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.3"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#Lion_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.3" stroke-dasharray="1.5 2.8" stroke-linecap="round"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#Lion_innerGold)" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Lion_ebony)"/>
  <!-- Crinière royale géométrique en or et ébène -->
  <polygon points="50,14 43,24 57,24" fill="#FFE899"/>
  <polygon points="43,24 35,21 40,30" fill="#D4AF37"/>
  <polygon points="57,24 65,21 60,30" fill="#B3861B"/>
  <polygon points="35,21 27,27 34,34" fill="#996D14"/>
  <polygon points="65,21 73,27 66,34" fill="#7A530B"/>
  <polygon points="27,27 21,36 30,41" fill="#D4AF37"/>
  <polygon points="21,36 18,47 28,48" fill="#B3861B"/>
  <polygon points="18,47 19,58 29,55" fill="#8C6212"/>
  <polygon points="19,58 23,68 32,62" fill="#5E4007"/>
  <polygon points="23,68 31,76 37,68" fill="#422D05"/>
  <polygon points="73,27 79,36 70,41" fill="#FFE082"/>
  <polygon points="79,36 82,47 72,48" fill="#D4AF37"/>
  <polygon points="82,47 81,58 71,55" fill="#AA7A18"/>
  <polygon points="81,58 77,68 68,62" fill="#75500A"/>
  <polygon points="77,68 69,76 63,68" fill="#4A3205"/>
  <polygon points="37,68 44,80 50,72" fill="#8C6212"/>
  <polygon points="63,68 56,80 50,72" fill="#B3861B"/>
  <polygon points="44,80 50,86 56,80" fill="#D4AF37"/>
  <!-- Visage du Lion -->
  <polygon points="50,42 36,46 38,62 50,68" fill="#2E2316"/>
  <polygon points="50,42 64,46 62,62 50,68" fill="#221A10"/>
  <polygon points="50,26 41,34 50,42" fill="#FFE58F"/>
  <polygon points="50,26 59,34 50,42" fill="#D4AF37"/>
  <polygon points="41,34 34,44 43,44" fill="#B88A1E"/>
  <polygon points="59,34 66,44 57,44" fill="#946C11"/>
  <polygon points="50,42 45,55 50,57" fill="#E8C86A"/>
  <polygon points="50,42 55,55 50,57" fill="#B88A1E"/>
  <polygon points="46,55 54,55 50,60" fill="#7A1C16"/>
  <polygon points="40,43 45,46 41,47" fill="#FFB703"/>
  <polygon points="60,43 55,46 59,47" fill="#FFB703"/>
  <circle cx="43" cy="45" r="1.3" fill="#FFF"/>
  <circle cx="57" cy="45" r="1.3" fill="#FFF"/>
  <polygon points="46,60 38,64 45,66 50,62" fill="#FDFBF7"/>
  <polygon points="54,60 62,64 55,66 50,62" fill="#E8DFD1"/>
  <polygon points="50,62 47,69 50,71 53,69" fill="#D4AF37"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Lion_sheen)"/>
</svg>`;

// 2. ÉLÉPHANT (Gardien Sacré) - Existant, refactorisé avec préfixe Elephant_
export const ELEPHANT_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-elephant</desc>
  <defs>
    <radialGradient id="Elephant_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1E1914"/>
      <stop offset="70%" stop-color="#110E0B"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="Elephant_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Elephant_sapphire" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3A86C8"/>
      <stop offset="100%" stop-color="#14365D"/>
    </linearGradient>
    <linearGradient id="Elephant_ivory" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="70%" stop-color="#F2EDE2"/>
      <stop offset="100%" stop-color="#D9CFBC"/>
    </linearGradient>
    <linearGradient id="Elephant_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#Elephant_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.3" stroke-dasharray="1.5 2.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#D4AF37" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Elephant_ebony)"/>
  <!-- Grandes oreilles en éventail -->
  <polygon points="40,32 18,22 13,38 22,58 35,54" fill="#2B2117"/>
  <polygon points="40,32 18,22 25,36" fill="#D4AF37"/>
  <polygon points="18,22 13,38 23,38" fill="#AA7A1E"/>
  <polygon points="13,38 22,58 28,48" fill="#5A3E0C"/>
  <polygon points="23,38 28,48 35,54" fill="#3D2908"/>
  <polygon points="20,32 25,27 28,34 23,39" fill="url(#Elephant_sapphire)"/>
  <polygon points="60,32 82,22 87,38 78,58 65,54" fill="#221A12"/>
  <polygon points="60,32 82,22 75,36" fill="#FFE58F"/>
  <polygon points="82,22 87,38 77,38" fill="#D4AF37"/>
  <polygon points="87,38 78,58 72,48" fill="#8C6212"/>
  <polygon points="77,38 72,48 65,54" fill="#4A3106"/>
  <polygon points="80,32 75,27 72,34 77,39" fill="url(#Elephant_sapphire)"/>
  <!-- Front et crâne -->
  <polygon points="50,18 40,26 50,34" fill="#FFE58F"/>
  <polygon points="50,18 60,26 50,34" fill="#D4AF37"/>
  <polygon points="40,26 34,36 43,42 50,34" fill="#AA7A1E"/>
  <polygon points="60,26 66,36 57,42 50,34" fill="#7D550C"/>
  <polygon points="50,24 53,28 50,32 47,28" fill="url(#Elephant_sapphire)" stroke="#FFE58F" stroke-width="1.2"/>
  <polygon points="36,36 42,40 37,42" fill="#E9C46A"/>
  <polygon points="64,36 58,40 63,42" fill="#E9C46A"/>
  <circle cx="39.5" cy="39" r="1.2" fill="#000"/>
  <circle cx="60.5" cy="39" r="1.2" fill="#000"/>
  <!-- Défenses d'ivoire sculpté -->
  <path d="M38,54 C30,62 26,72 32,80 C34,74 38,64 42,57 Z" fill="url(#Elephant_ivory)" stroke="#AA8232" stroke-width="1.2"/>
  <path d="M62,54 C70,62 74,72 68,80 C66,74 62,64 58,57 Z" fill="url(#Elephant_ivory)" stroke="#AA8232" stroke-width="1.2"/>
  <!-- Trompe en anneaux dorés -->
  <polygon points="43,42 57,42 55,50 45,50" fill="#D4AF37"/>
  <polygon points="45,50 55,50 54,58 46,58" fill="#AA7A1E"/>
  <polygon points="46,58 54,58 53,66 47,66" fill="#7D550C"/>
  <polygon points="47,66 53,66 52,74 48,74" fill="#5A3D08"/>
  <polygon points="48,74 52,74 50,82" fill="#3D2905"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Elephant_sheen)"/>
</svg>`;

// 3. LÉOPARD (Œil de Braise) - TRAVAIL 5 : Rosettes ambre sombre #B5651D (r=4.5, stroke=2, 3 par joue, 2 front)
export const LEOPARD_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-leopard</desc>
  <defs>
    <radialGradient id="Leopard_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#231C14"/>
      <stop offset="70%" stop-color="#120E0A"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="Leopard_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Leopard_amber" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B5651D"/>
      <stop offset="100%" stop-color="#8C4410"/>
    </linearGradient>
    <linearGradient id="Leopard_emerald" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#52B788"/>
      <stop offset="100%" stop-color="#1B4332"/>
    </linearGradient>
    <linearGradient id="Leopard_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.35"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <!-- Bague dorée r=48 et médaillon ébène -->
  <circle cx="50" cy="50" r="48" fill="url(#Leopard_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.4" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#B5651D" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Leopard_ebony)"/>
  <!-- Oreilles rondes de léopard -->
  <path d="M22,30 C20,17 35,15 39,27 Z" fill="#D4AF37" stroke="#2B1E09" stroke-width="1.3"/>
  <path d="M25,28 C24,20 33,19 35,26 Z" fill="#1A120C"/>
  <path d="M78,30 C80,17 65,15 61,27 Z" fill="#FFE58F" stroke="#2B1E09" stroke-width="1.3"/>
  <path d="M75,28 C76,20 67,19 65,26 Z" fill="#120E0A"/>
  <!-- Front et joues larges arrondies -->
  <polygon points="50,21 35,28 50,38" fill="#FFE58F"/>
  <polygon points="50,21 65,28 50,38" fill="#D4AF37"/>
  <path d="M35,28 Q18,38 23,56 Q28,68 39,64 L50,38 Z" fill="#C18F28" stroke="#2B1E09" stroke-width="1.3"/>
  <path d="M65,28 Q82,38 77,56 Q72,68 61,64 L50,38 Z" fill="#A3731B" stroke="#2B1E09" stroke-width="1.3"/>
  <!-- 2 ROSETTES SUR LE FRONT (r=4.5, stroke=2, ambre sombre #B5651D, centre presque noir #0D0906) -->
  <path d="M43,26 A4.5,4.5 0 1,1 48,27" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="45" cy="27" r="1.4" fill="#0D0906"/>
  <path d="M52,27 A4.5,4.5 0 1,1 57,26" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="55" cy="27" r="1.4" fill="#0D0906"/>
  <!-- 3 ROSETTES JOUE GAUCHE -->
  <path d="M26,38 A4.5,4.5 0 1,1 32,40" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="29" cy="40" r="1.4" fill="#0D0906"/>
  <path d="M24,49 A4.5,4.5 0 1,1 30,51" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="27" cy="51" r="1.4" fill="#0D0906"/>
  <path d="M28,60 A4.5,4.5 0 1,1 34,61" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="31" cy="61" r="1.4" fill="#0D0906"/>
  <!-- 3 ROSETTES JOUE DROITE -->
  <path d="M74,38 A4.5,4.5 0 1,0 68,40" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="71" cy="40" r="1.4" fill="#0D0906"/>
  <path d="M76,49 A4.5,4.5 0 1,0 70,51" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="73" cy="51" r="1.4" fill="#0D0906"/>
  <path d="M72,60 A4.5,4.5 0 1,0 66,61" fill="none" stroke="#B5651D" stroke-width="2" stroke-linecap="round"/>
  <circle cx="69" cy="61" r="1.4" fill="#0D0906"/>
  <!-- Yeux émeraude félins perçants -->
  <polygon points="36,38 46,41 38,45" fill="url(#Leopard_emerald)" stroke="#120E0A" stroke-width="1.3"/>
  <polygon points="64,38 54,41 62,45" fill="url(#Leopard_emerald)" stroke="#120E0A" stroke-width="1.3"/>
  <circle cx="41.5" cy="41.5" r="1.2" fill="#FFF"/>
  <circle cx="58.5" cy="41.5" r="1.2" fill="#FFF"/>
  <!-- Museau large et babines -->
  <polygon points="50,38 44,53 50,56" fill="#F4A261"/>
  <polygon points="50,38 56,53 50,56" fill="#D4AF37"/>
  <polygon points="44,53 56,53 50,58" fill="#B5651D" stroke="#2B1E09" stroke-width="1.3"/>
  <path d="M44,58 Q35,62 43,67 Q50,62 50,58 Z" fill="#FDFBF7" stroke="#2B1E09" stroke-width="1.3"/>
  <path d="M56,58 Q65,62 57,67 Q50,62 50,58 Z" fill="#E8DFD1" stroke="#2B1E09" stroke-width="1.3"/>
  <!-- Menton et bague dorée -->
  <polygon points="44,67 56,67 50,75" fill="#FFE58F" stroke="#2B1E09" stroke-width="1.3"/>
  <polygon points="47,75 53,75 50,79" fill="#D4AF37"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Leopard_sheen)"/>
</svg>`;

// 4. PANTHÈRE NOIRE (Ombre Royale) - Surfaces pleines #2B2B36 / #3A3A48 / #1C1C24, arêtes dorées >= 2, grands yeux #FFD60A
export const PANTHER_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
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

// 5. BUFFLE DU CAP (Casque Invincible) - TRAVAIL 6.2 : Cornes courbes dorées en bouclier, accent cuivre
export const BUFFALO_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-buffalo</desc>
  <defs>
    <radialGradient id="Buffalo_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#241E18"/>
      <stop offset="70%" stop-color="#14100C"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="Buffalo_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Buffalo_copper" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E28743"/>
      <stop offset="60%" stop-color="#B87333"/>
      <stop offset="100%" stop-color="#7A3E1D"/>
    </linearGradient>
    <linearGradient id="Buffalo_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#Buffalo_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.3" stroke-dasharray="1.5 2.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#Buffalo_copper)" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Buffalo_ebony)"/>
  <!-- LARGES CORNES COURBES EN BOUCLIER (CASQUE ROYAL DU BUFFLE) -->
  <path d="M50,22 C42,16 26,17 18,30 C13,38 15,48 24,46 C28,45 32,38 40,32 C46,28 49,27 50,27 Z" fill="url(#Buffalo_gold)" stroke="#2B1E09" stroke-width="1.3"/>
  <path d="M50,22 C58,16 74,17 82,30 C87,38 85,48 76,46 C72,45 68,38 60,32 C54,28 51,27 50,27 Z" fill="url(#Buffalo_gold)" stroke="#2B1E09" stroke-width="1.3"/>
  <!-- Bossage central des cornes (plaque frontale) -->
  <polygon points="50,22 41,28 50,33 59,28" fill="#AA7A1E" stroke="#2B1E09" stroke-width="1.2"/>
  <!-- Oreilles puissantes sous les cornes -->
  <polygon points="20,44 14,48 24,53" fill="url(#Buffalo_copper)" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="80,44 86,48 76,53" fill="url(#Buffalo_copper)" stroke="#2B1E09" stroke-width="1.2"/>
  <!-- Front massif et facettes en cuivre -->
  <polygon points="50,33 37,42 50,52" fill="url(#Buffalo_copper)"/>
  <polygon points="50,33 63,42 50,52" fill="#8C461E"/>
  <polygon points="37,42 30,58 42,62 50,52" fill="#2E231B" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="63,42 70,58 58,62 50,52" fill="#231B15" stroke="#2B1E09" stroke-width="1.2"/>
  <!-- Yeux sombres déterminés -->
  <polygon points="35,46 42,48 37,51" fill="#FFE58F" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="65,46 58,48 63,51" fill="#FFE58F" stroke="#2B1E09" stroke-width="1.2"/>
  <circle cx="38" cy="48" r="1.3" fill="#000"/>
  <circle cx="62" cy="48" r="1.3" fill="#000"/>
  <!-- Museau large et naseaux puissants (accent cuivre / or) -->
  <polygon points="42,62 58,62 55,75 45,75" fill="url(#Buffalo_copper)" stroke="#2B1E09" stroke-width="1.3"/>
  <circle cx="46" cy="71" r="1.6" fill="#14100C"/>
  <circle cx="54" cy="71" r="1.6" fill="#14100C"/>
  <polygon points="45,75 55,75 50,81" fill="#AA7A1E"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Buffalo_sheen)"/>
</svg>`;

// 6. CROCODILE DU NIL (Écailles Sacrées) - Tête vue DE DESSUS, museau long et plat, dents ivoire, narines au bout, bosses orbitales
export const CROCODILE_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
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

// 7. GIRAFE (Étoile de la Savane) - TRAVAIL 6.4 : Long cou, ossicônes, facettes ambre
export const GIRAFFE_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-giraffe</desc>
  <defs>
    <radialGradient id="Giraffe_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#221B13"/>
      <stop offset="70%" stop-color="#130F0A"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="Giraffe_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Giraffe_amber" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F4A261"/>
      <stop offset="60%" stop-color="#D48B30"/>
      <stop offset="100%" stop-color="#A25712"/>
    </linearGradient>
    <linearGradient id="Giraffe_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#Giraffe_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.3" stroke-dasharray="1.5 2.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#Giraffe_amber)" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Giraffe_ebony)"/>
  <!-- DEUX OSSICÔNES AU SOMMET DU CRÂNE -->
  <line x1="44" y1="24" x2="42" y2="15" stroke="#D4AF37" stroke-width="2" stroke-linecap="round"/>
  <circle cx="42" cy="14" r="2.2" fill="#7A3E15" stroke="#D4AF37" stroke-width="1.2"/>
  <line x1="56" y1="24" x2="58" y2="15" stroke="#D4AF37" stroke-width="2" stroke-linecap="round"/>
  <circle cx="58" cy="14" r="2.2" fill="#7A3E15" stroke="#D4AF37" stroke-width="1.2"/>
  <!-- Oreilles dressées élégantes -->
  <polygon points="38,24 26,22 36,29" fill="#F4A261" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="62,24 74,22 64,29" fill="#D4AF37" stroke="#2B1E09" stroke-width="1.2"/>
  <!-- Tête effilée et grands yeux expressifs -->
  <polygon points="50,22 41,30 50,38 59,30" fill="#FFE58F" stroke="#2B1E09" stroke-width="1.2"/>
  <circle cx="39" cy="30" r="2.2" fill="#2B1E09"/>
  <circle cx="61" cy="30" r="2.2" fill="#2B1E09"/>
  <circle cx="40" cy="29.2" r="0.9" fill="#FFF"/>
  <circle cx="62" cy="29.2" r="0.9" fill="#FFF"/>
  <!-- Museau fin ambré -->
  <polygon points="45,36 55,36 53,46 47,46" fill="#8C461E" stroke="#2B1E09" stroke-width="1.2"/>
  <!-- LONG COU MAJESTUEUX AVEC PLAQUES GÉOMÉTRIQUES D'AMBRE -->
  <polygon points="44,46 56,46 62,82 38,82" fill="#F4A261" stroke="#2B1E09" stroke-width="1.3"/>
  <!-- Plaques polygonales en ambre impérial -->
  <polygon points="46,50 54,49 52,56 45,55" fill="#994D18" stroke="#FFE58F" stroke-width="1.2"/>
  <polygon points="43,59 50,58 48,66 41,65" fill="#7A380E" stroke="#FFE58F" stroke-width="1.2"/>
  <polygon points="53,60 59,61 58,68 51,67" fill="#B5651D" stroke="#FFE58F" stroke-width="1.2"/>
  <polygon points="45,70 54,69 56,79 43,78" fill="#994D18" stroke="#FFE58F" stroke-width="1.2"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Giraffe_sheen)"/>
</svg>`;

// 8. AIGLE PÊCHEUR (Souverain des Airs) - TRAVAIL 6.5 : Tête blanche, bec d'or, ailes déployées, bleu nuit
export const EAGLE_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-eagle</desc>
  <defs>
    <radialGradient id="Eagle_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#16202E"/>
      <stop offset="70%" stop-color="#0E1622"/>
      <stop offset="100%" stop-color="#05080E"/>
    </radialGradient>
    <linearGradient id="Eagle_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Eagle_nightBlue" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2B4C7E"/>
      <stop offset="60%" stop-color="#1D3557"/>
      <stop offset="100%" stop-color="#0F1F38"/>
    </linearGradient>
    <linearGradient id="Eagle_ivory" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="70%" stop-color="#F4EFE6"/>
      <stop offset="100%" stop-color="#DCD4C4"/>
    </linearGradient>
    <linearGradient id="Eagle_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#Eagle_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.3" stroke-dasharray="1.5 2.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#Eagle_nightBlue)" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Eagle_ebony)"/>
  <!-- AILES DÉPLOYÉES EN ARRIÈRE-PLAN (ACCENT BLEU NUIT) -->
  <path d="M15,44 Q28,24 45,32 L40,54 Q25,56 15,44 Z" fill="url(#Eagle_nightBlue)" stroke="#2B1E09" stroke-width="1.3"/>
  <path d="M85,44 Q72,24 55,32 L60,54 Q75,56 85,44 Z" fill="url(#Eagle_nightBlue)" stroke="#2B1E09" stroke-width="1.3"/>
  <!-- Plumes caudales d'ébène et or -->
  <polygon points="40,68 50,82 60,68 50,72" fill="#D4AF37" stroke="#2B1E09" stroke-width="1.2"/>
  <!-- TÊTE BLANCHE ET IVOIRE IMPÉRIALE -->
  <polygon points="50,18 36,28 44,48 50,44" fill="url(#Eagle_ivory)" stroke="#2B1E09" stroke-width="1.3"/>
  <polygon points="50,18 64,28 56,48 50,44" fill="#E8DFD1" stroke="#2B1E09" stroke-width="1.3"/>
  <!-- Regard d'aigle perçant or et noir -->
  <polygon points="41,32 47,34 43,37" fill="#FFD700" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="59,32 53,34 57,37" fill="#FFD700" stroke="#2B1E09" stroke-width="1.2"/>
  <circle cx="44.5" cy="34.5" r="1.3" fill="#000"/>
  <circle cx="55.5" cy="34.5" r="1.3" fill="#000"/>
  <!-- GRAND BEC CROCHU D'OR ÉTINCELANT -->
  <path d="M44,42 Q50,40 56,42 L53,54 Q50,66 48,58 L44,42 Z" fill="#FFC300" stroke="#2B1E09" stroke-width="1.4"/>
  <polygon points="48,46 52,46 50,56" fill="#D4AF37"/>
  <circle cx="47" cy="45" r="0.9" fill="#2B1E09"/>
  <circle cx="53" cy="45" r="0.9" fill="#2B1E09"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Eagle_sheen)"/>
</svg>`;

// 9. GUÉPARD (Flèche d'Or) - TRAVAIL 6.6 : Larmes noires sous les yeux, taches pleines noires, accent safran
export const CHEETAH_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-cheetah</desc>
  <defs>
    <radialGradient id="Cheetah_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#241C12"/>
      <stop offset="70%" stop-color="#140F09"/>
      <stop offset="100%" stop-color="#060503"/>
    </radialGradient>
    <linearGradient id="Cheetah_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Cheetah_saffron" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFB703"/>
      <stop offset="60%" stop-color="#F4A261"/>
      <stop offset="100%" stop-color="#E76F51"/>
    </linearGradient>
    <linearGradient id="Cheetah_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#Cheetah_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.3" stroke-dasharray="1.5 2.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#Cheetah_saffron)" stroke-width="1.2"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Cheetah_ebony)"/>
  <!-- Petites oreilles rondes profilées pour la vitesse -->
  <path d="M25,28 C23,19 33,18 37,26 Z" fill="#D4AF37" stroke="#2B1E09" stroke-width="1.2"/>
  <path d="M27,27 C26,22 31,21 34,25 Z" fill="#120E0A"/>
  <path d="M75,28 C77,19 67,18 63,26 Z" fill="#FFE58F" stroke="#2B1E09" stroke-width="1.2"/>
  <path d="M73,27 C74,22 69,21 66,25 Z" fill="#120E0A"/>
  <!-- Tête racée fine et joues aérodynamiques -->
  <polygon points="50,22 38,29 50,38" fill="#FFE58F"/>
  <polygon points="50,22 62,29 50,38" fill="url(#Cheetah_saffron)"/>
  <polygon points="38,29 27,42 38,48 50,38" fill="#E9C46A" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="62,29 73,42 62,48 50,38" fill="#C8972E" stroke="#2B1E09" stroke-width="1.2"/>
  <!-- TACHES PLEINES NOIRES (PAS DE ROSETTES) -->
  <circle cx="44" cy="28" r="1.5" fill="#110E0A"/>
  <circle cx="56" cy="28" r="1.5" fill="#110E0A"/>
  <circle cx="33" cy="38" r="1.6" fill="#110E0A"/>
  <circle cx="67" cy="38" r="1.6" fill="#110E0A"/>
  <circle cx="32" cy="48" r="1.6" fill="#110E0A"/>
  <circle cx="68" cy="48" r="1.6" fill="#110E0A"/>
  <circle cx="36" cy="58" r="1.6" fill="#110E0A"/>
  <circle cx="64" cy="58" r="1.6" fill="#110E0A"/>
  <!-- Yeux ambrés en amande -->
  <polygon points="38,36 46,39 40,43" fill="#FFB703" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="62,36 54,39 60,43" fill="#FFB703" stroke="#2B1E09" stroke-width="1.2"/>
  <circle cx="42" cy="39" r="1.2" fill="#000"/>
  <circle cx="58" cy="39" r="1.2" fill="#000"/>
  <!-- LARMES NOIRES CARACTÉRISTIQUES (DES YEUX AUX BABINES) -->
  <path d="M43,41 C43,47 45,54 44,64" stroke="#110E0A" stroke-width="2" stroke-linecap="round" fill="none"/>
  <path d="M57,41 C57,47 55,54 56,64" stroke="#110E0A" stroke-width="2" stroke-linecap="round" fill="none"/>
  <!-- Museau fin et truffe noire -->
  <polygon points="50,38 46,54 50,57" fill="#F4A261"/>
  <polygon points="50,38 54,54 50,57" fill="#D4AF37"/>
  <polygon points="46,54 54,54 50,58" fill="#110E0A"/>
  <path d="M45,58 Q38,62 44,66 Q50,62 50,58 Z" fill="#FDFBF7" stroke="#2B1E09" stroke-width="1.2"/>
  <path d="M55,58 Q62,62 56,66 Q50,62 50,58 Z" fill="#E8DFD1" stroke="#2B1E09" stroke-width="1.2"/>
  <polygon points="45,66 55,66 50,75" fill="#FFE58F" stroke="#2B1E09" stroke-width="1.2"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Cheetah_sheen)"/>
</svg>`;

// 10. GORILLE À DOS ARGENTÉ (Patriarche d'Argent) - Tête de face, crête sagittale haute, sourcils lourds, narines larges, fourrure anthracite et reflets argent #C0C0C8
export const GORILLA_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-gorilla</desc>
  <defs>
    <radialGradient id="Gorilla_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1C1F26"/>
      <stop offset="70%" stop-color="#0F1117"/>
      <stop offset="100%" stop-color="#050608"/>
    </radialGradient>
    <linearGradient id="Gorilla_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Gorilla_silver" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F2F4F8"/>
      <stop offset="50%" stop-color="#C0C0C8"/>
      <stop offset="100%" stop-color="#8A8E99"/>
    </linearGradient>
    <linearGradient id="Gorilla_anthracite" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3A3F4B"/>
      <stop offset="60%" stop-color="#282C35"/>
      <stop offset="100%" stop-color="#1A1D24"/>
    </linearGradient>
    <linearGradient id="Gorilla_eye" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFD166"/>
      <stop offset="60%" stop-color="#FFB703"/>
      <stop offset="100%" stop-color="#C87D00"/>
    </linearGradient>
    <linearGradient id="Gorilla_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <!-- Bague dorée r=48 et médaillon ébène -->
  <circle cx="50" cy="50" r="48" fill="url(#Gorilla_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.5" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#C0C0C8" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Gorilla_ebony)"/>
  <!-- Crête sagittale haute en dôme (reflets argent #C0C0C8, sans oreilles rondes) -->
  <polygon points="50,13 35,21 38,31 50,28" fill="url(#Gorilla_silver)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="50,13 65,21 62,31 50,28" fill="#C0C0C8" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Tempes anguleuses en fourrure anthracite -->
  <polygon points="35,21 23,31 28,43 38,31" fill="url(#Gorilla_anthracite)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="65,21 77,31 72,43 62,31" fill="#282C35" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Arcade sourcilière très lourde et saillante en argent #C0C0C8 -->
  <polygon points="24,33 50,28 50,36 28,40" fill="url(#Gorilla_silver)" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <polygon points="76,33 50,28 50,36 72,40" fill="#C0C0C8" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <!-- Yeux ambrés profonds sous les sourcils lourds -->
  <polygon points="31,39 45,38 42,44 33,44" fill="url(#Gorilla_eye)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="69,39 55,38 58,44 67,44" fill="url(#Gorilla_eye)" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <circle cx="38.5" cy="41" r="1.8" fill="#0B0C10"/>
  <circle cx="61.5" cy="41" r="1.8" fill="#0B0C10"/>
  <!-- Pommettes et joues massives anthracite & argent -->
  <polygon points="28,40 18,52 25,66 36,58 35,45" fill="url(#Gorilla_anthracite)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="72,40 82,52 75,66 64,58 65,45" fill="#282C35" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="18,52 22,68 32,72 25,66" fill="url(#Gorilla_silver)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="82,52 78,68 68,72 75,66" fill="#C0C0C8" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Nez puissant et narines très larges sculptées -->
  <polygon points="50,36 36,48 35,59 50,62" fill="#464C5A" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="50,36 64,48 65,59 50,62" fill="#343946" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <ellipse cx="43.5" cy="54" rx="3.8" ry="4.5" fill="#12141A" stroke="#C0C0C8" stroke-width="2"/>
  <ellipse cx="56.5" cy="54" rx="3.8" ry="4.5" fill="#12141A" stroke="#C0C0C8" stroke-width="2"/>
  <!-- Gueule fermée large et mâchoire carrée -->
  <polygon points="35,59 50,62 65,59 68,68 50,70 32,68" fill="#3A3F4B" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="32,68 50,70 68,68 62,79 50,83 38,79" fill="url(#Gorilla_anthracite)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="38,79 50,83 62,79 50,86" fill="url(#Gorilla_silver)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Reflet dégradé -->
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Gorilla_sheen)"/>
</svg>`;

// 11. RHINOCÉROS (Bastion d'Ivoire) - Tête 3/4 vers le haut, DEUX cornes d'ivoire dorées l'une derrière l'autre, plis cuivre-gris
export const RHINO_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-rhino</desc>
  <defs>
    <radialGradient id="Rhino_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#241D18"/>
      <stop offset="70%" stop-color="#14100D"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="Rhino_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Rhino_ivoryGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFDF7"/>
      <stop offset="45%" stop-color="#FFE58F"/>
      <stop offset="100%" stop-color="#C89628"/>
    </linearGradient>
    <linearGradient id="Rhino_copper" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E08A4B"/>
      <stop offset="55%" stop-color="#B87333"/>
      <stop offset="100%" stop-color="#78421B"/>
    </linearGradient>
    <linearGradient id="Rhino_copperGrey" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#8A796E"/>
      <stop offset="55%" stop-color="#685A52"/>
      <stop offset="100%" stop-color="#463C37"/>
    </linearGradient>
    <linearGradient id="Rhino_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <!-- Bague dorée r=48 et médaillon ébène -->
  <circle cx="50" cy="50" r="48" fill="url(#Rhino_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.5" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#Rhino_copper)" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Rhino_ebony)"/>
  <!-- Oreilles tubulaires pointues dressées à l'arrière du crâne (pas d'oreilles rondes) -->
  <polygon points="50,26 45,14 56,22" fill="url(#Rhino_copperGrey)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="69,28 79,16 76,33" fill="url(#Rhino_copper)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Plis de peau cuirassés (nuque et épaule en cuivre-gris et cuivre, vue 3/4 vers le haut) -->
  <polygon points="56,22 76,33 83,52 67,54 52,36" fill="url(#Rhino_copperGrey)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="67,54 83,52 78,73 60,72" fill="url(#Rhino_copper)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Crâne et joues blindées en 3/4 -->
  <polygon points="44,32 56,22 67,54 48,56 36,44" fill="url(#Rhino_copper)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="48,56 67,54 60,72 41,74 33,62" fill="url(#Rhino_copperGrey)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Museau massif relevé vers l'avant-gauche -->
  <polygon points="20,54 36,44 48,56 33,62 19,68" fill="url(#Rhino_copperGrey)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="19,68 33,62 41,74 58,79 39,83 24,78" fill="url(#Rhino_copper)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- DEUX CORNES D'IVOIRE DORÉES L'UNE DERRIÈRE L'AUTRE -->
  <!-- 1) Grande corne antérieure sur le bout du museau -->
  <path d="M20,54 C15,39 15,24 19,13 C27,23 32,36 35,48 Z" fill="url(#Rhino_ivoryGold)" stroke="#D4AF37" stroke-width="2.4" stroke-linejoin="round"/>
  <!-- 2) Seconde corne postérieure juste derrière sur le chanfrein -->
  <path d="M36,44 C33,33 34,24 37,18 C43,25 46,33 48,41 Z" fill="url(#Rhino_ivoryGold)" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <!-- Œil vif ambré sous le pli orbital -->
  <polygon points="51,42 61,44 55,49" fill="#FFE58F" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <circle cx="55.5" cy="45" r="1.7" fill="#0E0B09"/>
  <!-- Narine large sculptée -->
  <circle cx="27" cy="64" r="2.6" fill="#14100D" stroke="#D4AF37" stroke-width="1.8"/>
  <!-- Reflet dégradé -->
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Rhino_sheen)"/>
</svg>`;

// 12. HIPPOPOTAME (Colosse du Fleuve) - Tête de face, énormes narines et yeux sur le dessus, gueule large avec deux canines ivoire, peau bleu-ardoise #4A5A78
export const HIPPO_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-hippo</desc>
  <defs>
    <radialGradient id="Hippo_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#151C28"/>
      <stop offset="70%" stop-color="#0C1018"/>
      <stop offset="100%" stop-color="#04060A"/>
    </radialGradient>
    <linearGradient id="Hippo_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Hippo_slate" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#64789E"/>
      <stop offset="50%" stop-color="#4A5A78"/>
      <stop offset="100%" stop-color="#313D54"/>
    </linearGradient>
    <linearGradient id="Hippo_ivory" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="65%" stop-color="#F5EFE4"/>
      <stop offset="100%" stop-color="#D9CEB8"/>
    </linearGradient>
    <linearGradient id="Hippo_eye" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFE885"/>
      <stop offset="100%" stop-color="#E09F1F"/>
    </linearGradient>
    <linearGradient id="Hippo_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <!-- Bague dorée r=48 et médaillon ébène -->
  <circle cx="50" cy="50" r="48" fill="url(#Hippo_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.5" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#4A5A78" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Hippo_ebony)"/>
  <!-- Petites oreilles pointues en losange sur les côtés hauts (pas d'oreilles rondes) -->
  <polygon points="28,24 19,15 23,28" fill="#4A5A78" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="72,24 81,15 77,28" fill="#4A5A78" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Yeux protubérants placés tout sur le dessus du crâne -->
  <polygon points="28,28 34,17 44,20 43,31" fill="#5E7296" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="72,28 66,17 56,20 57,31" fill="#4A5A78" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="36.5" cy="25" r="3.4" fill="url(#Hippo_eye)" stroke="#D4AF37" stroke-width="1.6"/>
  <circle cx="63.5" cy="25" r="3.4" fill="url(#Hippo_eye)" stroke="#D4AF37" stroke-width="1.6"/>
  <circle cx="36.5" cy="25" r="1.6" fill="#090C12"/>
  <circle cx="63.5" cy="25" r="1.6" fill="#090C12"/>
  <!-- Énorme museau supérieur en tonneau bleu-ardoise #4A5A78 -->
  <polygon points="43,31 57,31 64,44 50,48 36,44" fill="#5E7296" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="28,28 43,31 36,44 18,49 21,36" fill="#4A5A78" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="72,28 57,31 64,44 82,49 79,36" fill="#39465E" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="18,49 36,44 50,48 64,44 82,49 77,57 50,55 23,57" fill="url(#Hippo_slate)" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <!-- ÉNORMES NARINES sur le dessus du museau -->
  <ellipse cx="39" cy="41.5" rx="5.2" ry="3.6" fill="#121824" stroke="#D4AF37" stroke-width="2.2"/>
  <ellipse cx="61" cy="41.5" rx="5.2" ry="3.6" fill="#121824" stroke="#D4AF37" stroke-width="2.2"/>
  <!-- Gueule très large ouverte avec DEUX CANINES D'IVOIRE puissantes -->
  <polygon points="23,57 50,55 77,57 73,74 50,78 27,74" fill="#3D1722" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="30,74 34,56 41,75" fill="url(#Hippo_ivory)" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <polygon points="70,74 66,56 59,75" fill="url(#Hippo_ivory)" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <!-- Mâchoire inférieure massive bleu-ardoise -->
  <polygon points="25,72 41,75 50,77 59,75 75,72 67,83 50,86 33,83" fill="#4A5A78" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <!-- Reflet dégradé -->
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Hippo_sheen)"/>
</svg>`;

// 13. ZÈBRE (Éclair de la Savane) - Tête de face allongée, rayures noires et ivoire en facettes contrastées, crinière dressée dorée
export const ZEBRA_EMBLEM_FULL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <desc>afrisos-premium:avatar-emblem-zebra</desc>
  <defs>
    <radialGradient id="Zebra_ebony" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1E1B16"/>
      <stop offset="70%" stop-color="#100E0B"/>
      <stop offset="100%" stop-color="#050403"/>
    </radialGradient>
    <linearGradient id="Zebra_gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="Zebra_ivory" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="60%" stop-color="#FDFBF7"/>
      <stop offset="100%" stop-color="#E6DEC8"/>
    </linearGradient>
    <linearGradient id="Zebra_blackFacet" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#23232B"/>
      <stop offset="100%" stop-color="#121217"/>
    </linearGradient>
    <linearGradient id="Zebra_sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <!-- Bague dorée r=48 et médaillon ébène -->
  <circle cx="50" cy="50" r="48" fill="url(#Zebra_gold)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.5" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#FDFBF7" stroke-width="1.5"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#Zebra_ebony)"/>
  <!-- Crinière dressée dorée au sommet -->
  <polygon points="50,10 43,19 46,27 50,25" fill="#FFF3B0" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="50,10 57,19 54,27 50,25" fill="url(#Zebra_gold)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="43,19 38,24 44,29 46,27" fill="#D4AF37" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="57,19 62,24 56,29 54,27" fill="#B8860B" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Oreilles d'équidé élancées et pointues (pas d'oreilles rondes) -->
  <polygon points="38,27 25,13 28,26 34,32" fill="url(#Zebra_ivory)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="62,27 75,13 72,26 66,32" fill="url(#Zebra_ivory)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Tête de face allongée : alternance de facettes IVOIRE et NOIRES très contrastées -->
  <!-- Chevron 1 : Front Ivoire -->
  <polygon points="50,25 34,32 50,39 66,32" fill="url(#Zebra_ivory)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Chevron 2 : Rayure Noire supra-orbitaire -->
  <polygon points="34,32 29,40 50,47 50,39" fill="url(#Zebra_blackFacet)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="66,32 71,40 50,47 50,39" fill="#15151C" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Chevron 3 : Rayure Ivoire des pommettes -->
  <polygon points="29,40 31,50 50,56 50,47" fill="url(#Zebra_ivory)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="71,40 69,50 50,56 50,47" fill="#EFE8DC" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Yeux ambrés expressifs sur les côtés de la tête allongée -->
  <polygon points="29,41 39,44 33,48" fill="#FFB703" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="71,41 61,44 67,48" fill="#FFB703" stroke="#D4AF37" stroke-width="1.8" stroke-linejoin="round"/>
  <circle cx="34.5" cy="44.5" r="1.6" fill="#09090C"/>
  <circle cx="65.5" cy="44.5" r="1.6" fill="#09090C"/>
  <!-- Chevron 4 : Rayure Noire du chanfrein -->
  <polygon points="31,50 34,59 50,64 50,56" fill="url(#Zebra_blackFacet)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="69,50 66,59 50,64 50,56" fill="#15151C" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Chevron 5 : Rayure Ivoire pré-nasale -->
  <polygon points="34,59 37,68 50,72 50,64" fill="url(#Zebra_ivory)" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <polygon points="66,59 63,68 50,72 50,64" fill="#EFE8DC" stroke="#D4AF37" stroke-width="2" stroke-linejoin="round"/>
  <!-- Museau allongé noir velouté et naseaux ivoire/or -->
  <polygon points="37,68 50,72 63,68 59,80 50,85 41,80" fill="url(#Zebra_blackFacet)" stroke="#D4AF37" stroke-width="2.2" stroke-linejoin="round"/>
  <circle cx="44.5" cy="76" r="2.2" fill="#07070A" stroke="#FDFBF7" stroke-width="1.6"/>
  <circle cx="55.5" cy="76" r="2.2" fill="#07070A" stroke="#FDFBF7" stroke-width="1.6"/>
  <!-- Reflet dégradé -->
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#Zebra_sheen)"/>
</svg>`;

export const ALL_PREMIUM_AVATAR_ASSETS: PremiumAvatarAsset[] = [
  {
    id: 'avatar-emblem-lion',
    name: 'Lion — Roi Majestueux',
    category: 'emblem',
    rarity: 'LEGENDAIRE',
    priceTokens: 50,
    description: "Emblème royal du Lion d'Afrique en médaillon d'or ciselé, ivoire et ambre impérial.",
    accent: '#D4AF37',
    svg: LION_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-elephant',
    name: 'Éléphant — Gardien Sacré',
    category: 'emblem',
    rarity: 'EPIQUE',
    priceTokens: 30,
    description: "Emblème noble de l'Éléphant d'Afrique, défenses d'ivoire sculpté et géométrie d'or et saphir.",
    accent: '#3A86C8',
    svg: ELEPHANT_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-leopard',
    name: 'Léopard — Œil de Braise',
    category: 'emblem',
    rarity: 'EPIQUE',
    priceTokens: 30,
    description: "Emblème félin d'agilité et de prestance, rosettes d'ambre ardent, regard émeraude et or ébène.",
    accent: '#B5651D',
    svg: LEOPARD_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-panther',
    name: 'Panthère Noire — Ombre Royale',
    category: 'emblem',
    rarity: 'LEGENDAIRE',
    priceTokens: 50,
    description: "Emblème souverain de la Panthère noire, pelage velouté d'ébène aux arêtes d'or ciselé et regard jaune vif étincelant.",
    accent: '#FFD700',
    svg: PANTHER_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-buffalo',
    name: 'Buffle du Cap — Casque Invincible',
    category: 'emblem',
    rarity: 'EPIQUE',
    priceTokens: 35,
    description: "Emblème de puissance souveraine, larges cornes courbes en bouclier royal et facettes de cuivre pur.",
    accent: '#B87333',
    svg: BUFFALO_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-crocodile',
    name: 'Crocodile du Nil — Écailles Sacrées',
    category: 'emblem',
    rarity: 'EPIQUE',
    priceTokens: 35,
    description: "Emblème protecteur des eaux africaines, museau cuirassé, dents d'ivoire sculpté et écailles d'émeraude profonde.",
    accent: '#2D6A4F',
    svg: CROCODILE_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-giraffe',
    name: 'Girafe — Étoile de la Savane',
    category: 'emblem',
    rarity: 'RARE',
    priceTokens: 25,
    description: "Emblème d'élégance et de vision haute, ossicônes coiffés d'or et plaques géométriques d'ambre ardent.",
    accent: '#F4A261',
    svg: GIRAFFE_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-eagle',
    name: 'Aigle Pêcheur — Souverain des Airs',
    category: 'emblem',
    rarity: 'LEGENDAIRE',
    priceTokens: 45,
    description: "Emblème impérial de l'aigle pêcheur africain, tête d'ivoire pur, grand bec d'or étincelant et ailes déployées bleu nuit.",
    accent: '#1D3557',
    svg: EAGLE_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-cheetah',
    name: 'Guépard — Flèche d’Or',
    category: 'emblem',
    rarity: 'RARE',
    priceTokens: 25,
    description: "Emblème félin de vitesse pure, larmes noires sacrées descendant des yeux ambrés et taches d'ébène sur robe safran.",
    accent: '#FFB703',
    svg: CHEETAH_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-gorilla',
    name: 'Gorille à Dos Argenté — Patriarche d’Argent',
    category: 'emblem',
    rarity: 'LEGENDAIRE',
    priceTokens: 50,
    description: "Emblème souverain du Gorille à dos argenté, crête sagittale haute, sourcils lourds et fourrure anthracite aux reflets d'argent pur.",
    accent: '#C0C0C8',
    svg: GORILLA_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-rhino',
    name: 'Rhinocéros — Bastion d’Ivoire',
    category: 'emblem',
    rarity: 'EPIQUE',
    priceTokens: 35,
    description: "Emblème de force indomptable, double corne d'ivoire doré dressée vers le ciel et cuirasse en plis de cuivre et gris.",
    accent: '#B87333',
    svg: RHINO_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-hippo',
    name: 'Hippopotame — Colosse du Fleuve',
    category: 'emblem',
    rarity: 'EPIQUE',
    priceTokens: 35,
    description: "Emblème gardien des grands fleuves d'Afrique, peau bleu-ardoise, regard haut perché et larges canines d'ivoire sculpté.",
    accent: '#4A5A78',
    svg: HIPPO_EMBLEM_FULL_SVG
  },
  {
    id: 'avatar-emblem-zebra',
    name: 'Zèbre — Éclair de la Savane',
    category: 'emblem',
    rarity: 'RARE',
    priceTokens: 25,
    description: "Emblème d'harmonie et de liberté, rayures d'ébène et d'ivoire en facettes contrastées couronnées d'une crinière dressée d'or.",
    accent: '#FDFBF7',
    svg: ZEBRA_EMBLEM_FULL_SVG
  }
];

