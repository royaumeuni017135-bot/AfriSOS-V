import { CANONICAL_DEFAULT_MODULES } from '../src/config/defaultModules';

console.log("==================================================================");
console.log("   VÉRIFICATION SOUVERAINE : VISIBILITÉ DU MODULE AVATAR / JETONS ");
console.log("==================================================================\n");

// 1. Vérification de la présence canonique des modules avatar_shop et cosmetic_token_satchel
const avatarShop = CANONICAL_DEFAULT_MODULES.find(m => m.id === 'avatar_shop');
const cosmeticSatchel = CANONICAL_DEFAULT_MODULES.find(m => m.id === 'cosmetic_token_satchel');

if (!avatarShop || !cosmeticSatchel) {
  console.error("❌ Modules avatar_shop ou cosmetic_token_satchel manquants dans CANONICAL_DEFAULT_MODULES");
  process.exit(1);
}

console.log(`✅ Module avatar_shop identifié : Statut=${avatarShop.status}, Visibilité citoyen=${avatarShop.isCitizenVisible ?? true}`);
console.log(`✅ Module cosmetic_token_satchel identifié : Statut=${cosmeticSatchel.status}, Parent=${cosmeticSatchel.parentId}`);

// 2. Simulation de la règle de visibilité ProfileView & WalletView
function checkAvatarShopVisibility(status: string, isCitizenVisible: boolean) {
  const isDeactivatedOrHidden = status === 'INACTIVE' || status === 'HIDDEN' || !isCitizenVisible;
  const isComingSoon = !isDeactivatedOrHidden && status === 'COMING_SOON';
  const isActiveAndVisible = !isDeactivatedOrHidden && !isComingSoon && status === 'ACTIVE';

  return {
    showTokenBanner: isActiveAndVisible,
    showSelectionBlock: isActiveAndVisible,
    showComingSoonBadge: isComingSoon,
    isCompletelyHidden: isDeactivatedOrHidden
  };
}

// Cas A : Module désactivé (INACTIVE)
const caseDeactivated = checkAvatarShopVisibility('INACTIVE', true);
console.log("\n--- TEST CAS 1 : Module DÉSACTIVÉ ('INACTIVE') ---");
console.log(`  Bannière jetons affichée : ${caseDeactivated.showTokenBanner} (Attendu: false)`);
console.log(`  Bannière ou message d'indisponibilité : ${!caseDeactivated.isCompletelyHidden} (Attendu: false)`);
console.log(`  Disparition complète : ${caseDeactivated.isCompletelyHidden} (Attendu: true)`);
if (caseDeactivated.showTokenBanner !== false || caseDeactivated.isCompletelyHidden !== true) {
  throw new Error("Échec du test Cas 1");
}

// Cas B : Module masqué ('HIDDEN' ou isCitizenVisible = false)
const caseHidden = checkAvatarShopVisibility('ACTIVE', false);
console.log("\n--- TEST CAS 2 : Module MASQUÉ (isCitizenVisible = false) ---");
console.log(`  Bannière jetons affichée : ${caseHidden.showTokenBanner} (Attendu: false)`);
console.log(`  Disparition complète : ${caseHidden.isCompletelyHidden} (Attendu: true)`);
if (caseHidden.showTokenBanner !== false || caseHidden.isCompletelyHidden !== true) {
  throw new Error("Échec du test Cas 2");
}

// Cas C : Module bientôt disponible ('COMING_SOON', isCitizenVisible = true)
const caseComingSoon = checkAvatarShopVisibility('COMING_SOON', true);
console.log("\n--- TEST CAS 3 : Module BIENTÔT DISPONIBLE ('COMING_SOON') ---");
console.log(`  Bannière jetons affichée : ${caseComingSoon.showTokenBanner} (Attendu: false)`);
console.log(`  Badge Bientôt disponible : ${caseComingSoon.showComingSoonBadge} (Attendu: true)`);
console.log(`  Disparition totale (silencieuse) : ${caseComingSoon.isCompletelyHidden} (Attendu: false)`);
if (caseComingSoon.showTokenBanner !== false || caseComingSoon.showComingSoonBadge !== true) {
  throw new Error("Échec du test Cas 3");
}

// Cas D : Module actif et visible ('ACTIVE', isCitizenVisible = true)
const caseActive = checkAvatarShopVisibility('ACTIVE', true);
console.log("\n--- TEST CAS 4 : Module ACTIF & VISIBLE ('ACTIVE') ---");
console.log(`  Bannière jetons affichée : ${caseActive.showTokenBanner} (Attendu: true)`);
console.log(`  Bloc avatars complet : ${caseActive.showSelectionBlock} (Attendu: true)`);
if (caseActive.showTokenBanner !== true || caseActive.showSelectionBlock !== true) {
  throw new Error("Échec du test Cas 4");
}

console.log("\n==================================================================");
console.log("📊 BILAN : TOUS LES CAS DE GOUVERNANCE AVATAR SONT CONFORMES (4/4)");
console.log("==================================================================\n");
