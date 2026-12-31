import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Lecture d'un fichier du dépôt (partagée par les blocs ajoutés plus bas). */
const read = (p: string): string => fs.readFileSync(path.resolve(__dirname, '../../', p), 'utf8');

describe('Audit du 3 décembre : corrections', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/badges/badgeRoutes.ts', 'utf8') + fs.readFileSync('server/storage/storageRoutes.ts', 'utf8');
  const modal = fs.readFileSync('src/components/SecurityPackModal.tsx', 'utf8');

  it('un commentaire ne peut pas être créé déjà épinglé ou déjà aimé (hors fondateur)', () => {
    expect(rules).toMatch(/!\('pinned' in request\.resource\.data\) && !\('pinnedAt' in request\.resource\.data\)/);
    expect(rules).toMatch(/!\('likedBy' in request\.resource\.data\) && !\('likesCount' in request\.resource\.data\)/);
  });
  it('un cercle familial ne peut contenir que son créateur à la création', () => {
    expect(rules).toMatch(/memberIds', \[request\.auth\.uid\]\)\.hasOnly\(\[request\.auth\.uid\]\)/);
  });
  it('l\'abonnement push n\'accepte que les vrais services de notification', () => {
    const push = fs.readFileSync('server/push/pushRoutes.ts', 'utf8');
    expect(push).toMatch(/isAllowedPushEndpoint\(String\(subscription\.endpoint\)\)/);
    expect(push).toMatch(/fcm\.googleapis\.com/);
    expect(push).toMatch(/\.push\.services\.mozilla\.com/);
  });
  it('le mode test (VITEST) ne désactive jamais la protection en production', () => {
    expect(srv).toMatch(/Boolean\(process\.env\.VITEST\) && process\.env\.NODE_ENV !== "production"/);
  });
  it('l\'aide du Pack Sécurité est exacte : 1 alerte, contacts vérifiés, SMS inclus restants', () => {
    expect(modal).toMatch(/1 alerte SOS = 1 alerte comptée/);
    expect(modal).toMatch(/active-pack-sms-left/);
    expect(modal).not.toMatch(/900 SMS au maximum/);
  });
});

describe('Fil communautaire et votes', () => {
  it('le fil communautaire garde les publications expirées visibles', () => {
    const v = fs.readFileSync('src/components/Views/PublicationsView.tsx', 'utf8');
    expect(v).toMatch(/includeExpired: true/);
  });
  it('un vote de citoyen ne rouvre pas un incident rejeté ou résolu', () => {
    const r = fs.readFileSync('firestore.rules', 'utf8');
    expect(r).toMatch(/in \['rejete', 'resolu'\]\)/);
  });
});

describe('Filtres du fil communautaire', () => {
  const v = fs.readFileSync('src/components/Views/PublicationsView.tsx', 'utf8');
  it('« En cours » est le premier filtre et le filtre par défaut', () => {
    expect(v).toMatch(/initialFilter === 'ALL' \? 'ONGOING' : initialFilter/);
    expect(v.indexOf('data-testid="filter-ongoing"')).toBeGreaterThan(0);
    expect(v.indexOf('data-testid="filter-ongoing"')).toBeLessThan(v.indexOf("onClick={() => setFilter('ALL')}"));
  });
  it('« Tous » et « Expiré » reçoivent aussi les éléments expirés', () => {
    expect(v).toMatch(/includeExpired: true/);
    expect(v).toMatch(/case 'ONGOING':\s+items = allFeedItems\.filter\(isOngoingItem\)/);
  });
});

describe('Boutons J\'aime en mode sombre', () => {
  it('icône et chiffre utilisent le même vert clair quand la vidéo est aimée', () => {
    const v = fs.readFileSync('src/components/VoteButtons.tsx', 'utf8');
    expect(v).not.toMatch(/dark:text-emerald-400' : ''/);
    expect((v.match(/dark:text-emerald-300/g) || []).length).toBeGreaterThanOrEqual(3);
  });
});

describe('Diagnostic PWA, lieux surveillés, protection de trajet', () => {
  it('la page /pwa-diagnostic est réservée au fondateur suprême', () => {
    const a = fs.readFileSync('src/App.tsx', 'utf8');
    expect(a).toMatch(/'\/pwa-diagnostic' && isSuperFounder/);
  });
  it('un repli HTML sur /sw.js n\'est plus jugé valide', () => {
    const v = fs.readFileSync('src/components/Views/PwaDiagnosticView.tsx', 'utf8');
    expect(v).toMatch(/swMime\.includes\('text'\) && !swMime\.includes\('html'\)/);
  });
  it('les textes des lieux surveillés sont exacts', () => {
    const i = fs.readFileSync('src/components/Views/InboxView.tsx', 'utf8');
    expect(i).not.toMatch(/à moins de 2 km/);
    const al = fs.readFileSync('src/components/Views/AlertsView.tsx', 'utf8');
    expect(al).toMatch(/ajoutez-les aussi dans Notifications/);
  });
  it('les modules de Protection de Trajet sont mieux séparés', () => {
    const t = fs.readFileSync('src/components/Views/TripProtectionView.tsx', 'utf8');
    expect((t.match(/px-2\.5 sm:px-4 py-3 space-y-5 w-full/g) || []).length).toBeGreaterThanOrEqual(3);
  });
});

describe('Protection de Trajet : corrections', () => {
  const dec = fs.readFileSync('src/services/TripDecisionService.ts', 'utf8');
  const view = fs.readFileSync('src/components/Views/TripProtectionView.tsx', 'utf8');
  const repo = fs.readFileSync('src/repositories/ProtectedTripRepository.ts', 'utf8');
  it('plus de faux « Itinéraire B » avec un indice de sécurité inventé', () => {
    expect(dec).not.toMatch(/Voie de Contournement/);
    expect(dec).not.toMatch(/alt_bypass_1/);
  });
  it('le suivi reprend après un retour sur la page et s\'arrête si le GPS est refusé', () => {
    expect(view).toMatch(/useState<boolean>\(\(\) => \{\s+const t = ProtectedTripRepository\.getActiveTrip\(\)/);
    expect(view).toMatch(/err\.code === 1/);
  });
  it('un échec au démarrage du trajet est annoncé', () => {
    expect(view).toMatch(/Impossible de démarrer le suivi du trajet/);
  });
  it('le compteur de trajets n\'est plus gonflé toutes les 15 secondes', () => {
    expect(repo).toMatch(/if \(isNewTrip\) this\.incrementMobilityAnalytics\(trip\)/);
  });
  it('le type de lieu « Autre » est proposé', () => {
    expect(view).toMatch(/id: 'OTHER', label: 'Autre'/);
  });
});

describe('Lot "tout corriger" (trajet, favoris, sécurité)', () => {
  const read = (p: string) => require('fs').readFileSync(require('path').resolve(__dirname, '../../', p), 'utf8');
  it('alerte proches : accord explicite, une seule alerte, surveillance serveur', () => {
    const t = read('server/family/tripAlerts.ts');
    expect(t).toMatch(/safetyWatch !== true/);
    expect(t).toMatch(/alertedAt/);
    expect(read('server.ts')).toMatch(/familyTripWatch\.checkStalledTrips/);
    expect(read('src/components/Family/FamilyTripShare.tsx')).toMatch(/safety-watch-consent/);
  });
  it('alternative choisie = alternative suivie', () => {
    expect(read('src/services/TripProtectionService.ts')).toMatch(/followedAlternativeId/);
  });
  it('favoris : limite, doublons, vraies coordonnées', () => {
    const r = read('src/repositories/FavoriteRepository.ts');
    expect(r).toMatch(/MAX_FAVORITES/);
    expect(read('src/components/Views/ProfileView.tsx')).not.toMatch(/5\.3489 \+ \(Math\.random/);
  });
  it('sécurité : clé wallet liée au compte, anti-devinette liaison téléphone', () => {
    const s = read('server.ts') + read('server/phone/phoneRoutes.ts') + read('server/wallet/walletRoutes.ts');
    expect(s).toMatch(/wallet_\$\{uid\}_\$\{idempotencyKey\}/);
    expect(s).toMatch(/phone_link_verify_user/);
  });
});

describe('Gérer mes abonnements', () => {
  const read = (p: string) => require('fs').readFileSync(require('path').resolve(__dirname, '../../', p), 'utf8');
  it('bouton dans la page des offres, routes serveur branchées, hooks avant le return anticipé', () => {
    expect(read('src/components/OffersPage.tsx')).toMatch(/manage-subscriptions-btn/);
    expect(read('server.ts')).toMatch(/registerMySubscriptionsRoutes\(app/);
    const c = read('src/components/ManageSubscriptionsPage.tsx');
    expect(c.indexOf('if (!isOpen) return null')).toBeGreaterThan(c.lastIndexOf('useEffect('));
    const s = read('server/mySubscriptions.ts');
    expect(s).toMatch(/confirm !== true/);
    expect(s).toMatch(/Aucun remboursement|pas de remboursement/i);
  });
});

describe('Boutique unique et pop-up des avantages', () => {
  const read = (p: string) => require('fs').readFileSync(require('path').resolve(__dirname, '../../', p), 'utf8');
  it('la route wallet ouvre la Boutique, sans solde FCFA', () => {
    expect(read('src/App.tsx')).toMatch(/<BoutiqueView/);
    const b = read('src/components/Views/BoutiqueView.tsx');
    expect(b).toMatch(/directOnly/);
    expect(b).not.toMatch(/availableCredits|Recharger/);
    expect(b).toMatch(/PageHeader/);
  });
  it('jetons : mode paiement direct sans crédit FCFA', () => {
    const s = read('src/components/Wallet/CosmeticTokenSatchelModal.tsx');
    expect(s).toMatch(/directOnly \? null/);
    expect(s).toMatch(/!directOnly &&/);
  });
  it('chaque offre à avantages ouvre d\'abord le pop-up', () => {
    const o = read('src/components/OffersPage.tsx');
    expect(o).toMatch(/setInfoOffer\(o\)/);
    expect(o).toMatch(/benefits:/);
  });
});

describe('Pop-ups de boutique : en-têtes compacts et Style instantané', () => {
  const read = (p: string) => require('fs').readFileSync(require('path').resolve(__dirname, '../../', p), 'utf8');
  it('en mode intégré, Avatars, Raphaël et Style cachent leur propre en-tête', () => {
    expect(read('src/components/Avatars/AvatarShopModal.tsx')).toMatch(/\{!embedded && \(\s*<div className="p-4 border-b/);
    expect(read('src/components/Copilot/RaphaelSkillShopModal.tsx')).toMatch(/\{!embedded && \(/);
    expect(read('src/components/profile/StyleShopModal.tsx')).toMatch(/\{!embedded && \(/);
  });
  it('Style : catalogue mis en cache et préchargé', () => {
    const s = read('src/components/profile/StyleShopModal.tsx');
    expect(s).toMatch(/catalogCache/);
    expect(s).toMatch(/export function prefetchStyleCatalog/);
    expect(read('src/components/Views/BoutiqueView.tsx')).toMatch(/prefetchStyleCatalog\(\)/);
  });
});

describe('Page Services : plus de solde Wallet', () => {
  it('jetons affichés, aucun blocage « solde insuffisant », paiement direct au prestataire', () => {
    const s = require('fs').readFileSync(require('path').resolve(__dirname, '../../src/components/Views/ServicesView.tsx'), 'utf8');
    expect(s).toMatch(/services-token-card/);
    expect(s).toMatch(/services-direct-pay/);
    expect(s).not.toMatch(/userWalletBalance|Solde Wallet|purchaseWithWallet/);
  });
});

describe('Pass Sentinelle : aucune promesse non livrée, règle des jetons exacte', () => {
  const read = (p: string) => require('fs').readFileSync(require('path').resolve(__dirname, '../../', p), 'utf8');
  it('la liste des avantages ne cite que ce qui existe', () => {
    const s = read('src/config/sentinelPass.ts');
    expect(s).not.toMatch(/Alerter mon quartier|SMS Prioritaires|Rapport Hebdomadaire/);
    expect(read('src/components/OffersPage.tsx')).not.toMatch(/1 SMS prioritaire\/jour/);
  });
  it('la règle des jetons mentionne le code cadeau', () => {
    expect(read('src/shared/tokenTerms.ts')).toMatch(/code cadeau/);
    expect(read('src/shared/tokenTerms.ts')).not.toMatch(/ni transférés à une autre personne/);
  });
});

describe('Pro : zones à risque avancées réelles sur la carte', () => {
  const map = fs.readFileSync('src/components/pro/ProMapTab.tsx', 'utf8');
  const dash = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  it('la carte Pro dessine des cercles pour les signalements élevés/critiques récents', () => {
    expect(map).toContain('riskIncidents');
    expect(map).toContain("i.severity !== 'eleve' && i.severity !== 'critique'");
    expect(map).toContain('L.circle');
    expect(map).toContain('escapeHtml(z.title');
  });
  it('les incidents sont transmis de App au tableau Pro puis à la carte', () => {
    expect(app).toMatch(/<ProDashboardView\s+incidents=\{incidents\}/);
    expect(dash).toContain('riskIncidents={incidents}');
  });
});

describe('Pass Trajet réel (achat direct + alerte « pas arrivé »)', () => {
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wallet/saspayDeps.ts', 'utf8');
  const trips = fs.readFileSync('server/family/tripAlerts.ts', 'utf8');
  const offers = fs.readFileSync('src/components/OffersPage.tsx', 'utf8');
  it('le serveur recalcule le prix et active le Pass une seule fois', () => {
    expect(srv).toContain('type === "TRIP_PASS"');
    expect(srv).toContain('findEntitlementOffer(type, itemId)');
    expect(srv).toContain('findTripPassOption(itemId)');
    expect(srv).toContain('ent_${orderId}');
  });
  it("l'alerte « pas arrivé » n'existe qu'avec un Pass actif", () => {
    expect(trips).toContain('trip.passActive !== true');
    expect(trips).toContain('tripPassActive(db, user.uid');
  });
  it("l'offre n'est plus « Bientôt » et ouvre le paiement direct", () => {
    expect(offers).toContain("action: 'trip_pass'");
    expect(offers).toContain('<TripPassModal');
  });
});

describe('Pack Aînés réel', () => {
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wallet/saspayDeps.ts', 'utf8');
  const el = fs.readFileSync('server/family/elders.ts', 'utf8');
  const offers = fs.readFileSync('src/components/OffersPage.tsx', 'utf8');
  const dash = fs.readFileSync('src/components/Views/FamilyDashboardView.tsx', 'utf8');
  it('achat serveur + surveillance toutes les 5 min', () => {
    expect(srv).toContain('type === "AINES_PACK"');
    expect(srv).toContain('eldersWatch.checkElders()');
  });
  it("le parent doit accepter et l'abonné doit avoir un Pack actif", () => {
    expect(el).toContain('doc.consent !== true');
    expect(el).toContain('Il faut un Pack Aînés actif.');
    expect(el).toContain('Seul le responsable du cercle');
  });
  it("l'offre n'est plus « Bientôt » ; la carte du parent est dans Famille", () => {
    expect(offers).toContain("action: 'aines'");
    expect(dash).toContain('<ElderCheckinCard />');
  });
});

describe('Pro SaaS : rappel de renouvellement, reçus, export', () => {
  const srv = fs.readFileSync('server.ts', 'utf8');
  const manage = fs.readFileSync('src/components/ManageSubscriptionsPage.tsx', 'utf8');
  const alerts = fs.readFileSync('src/components/pro/ProAlertsTab.tsx', 'utf8');
  it('le rappel part 7 jours avant la fin, une fois par échéance', () => {
    expect(srv).toContain('renewalReminderDue(data, now)');
    expect(srv).toContain('reminderForExpiry');
  });
  it('les reçus sont listés et ouvrables', () => {
    expect(manage).toContain('/api/subscriptions/receipts');
    expect(manage).toContain('data-testid="open-receipt"');
  });
  it("l'export CSV est réservé au propriétaire et aux administrateurs", () => {
    expect(alerts).toContain("myRole === 'OWNER' || myRole === 'ADMIN'");
    expect(alerts).toContain('export-alerts-csv');
  });
});

describe('Lancement Pass Trajet : reçu e-mail, plus de « Wallet », achat utile', () => {
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wallet/saspayDeps.ts', 'utf8');
  const modal = fs.readFileSync('src/components/TripPassModal.tsx', 'utf8');
  const offers = fs.readFileSync('src/components/OffersPage.tsx', 'utf8');
  const faq = fs.readFileSync('src/services/faqConfigService.ts', 'utf8');
  const family = fs.readFileSync('src/components/Views/FamilyDashboardView.tsx', 'utf8');
  it('chaque offre payée par SasPay envoie son reçu (une seule fois par commande)', () => {
    expect(srv).toContain('async function sendOfferReceipt');
    expect(srv).toContain('dedupeKey: `offer_${orderId}`');
    expect(srv).toContain('intent.type !== "FAMILY_PLAN"');
  });
  it('le Pass Trajet ne se vend pas à quelqu\'un sans proche dans son cercle', () => {
    expect(modal).toContain('needsRelatives');
    expect(modal).toContain('disabled={busy || needsRelatives}');
  });
  it('le Pass Trajet suit le module des alertes de trajet', () => {
    expect(offers).toContain("pass_trajet: 'family_trip_alerts'");
  });
  it("plus de mention « Wallet » côté citoyen (FAQ, Famille)", () => {
    expect(faq).not.toContain('Comment consulter mon solde Wallet');
    expect(family).not.toContain('Solde Wallet AfriSOS');
    expect(family).not.toContain('recharges avec Wallet');
  });
});

describe('Boutique accueillante + vitrine pilotée par le Fondateur', () => {
  const read = (p: string) => require('fs').readFileSync(require('path').resolve(__dirname, '../../', p), 'utf8');
  it('la Boutique a un bandeau, des tendances et des tuiles (plus une liste)', () => {
    const b = read('src/components/Views/BoutiqueView.tsx');
    expect(b).toContain('data-testid="boutique-hero"');
    expect(b).toContain('data-testid="boutique-trending"');
    expect(b).toContain('grid grid-cols-2 gap-3');
  });
  it("seul le Fondateur voit le bouton d'édition, sur la page même", () => {
    const b = read('src/components/Views/BoutiqueView.tsx');
    expect(b).toMatch(/\{isFounder && \(\s*<button[^>]*showcase-edit-btn/);
    expect(b).toContain('{isFounder && <ShopShowcaseEditor');
  });
  it('la vitrine est stockée dans appSettings (lecture publique, écriture Fondateur)', () => {
    expect(read('src/config/boutiqueShowcase.ts')).toContain("id: 'boutiqueShowcase'");
    const rules = read('firestore.rules');
    expect(rules).toMatch(/match \/appSettings\/\{docId\} \{\s*allow read: if true;\s*allow write: if isFounder\(\);/);
  });
  it('les images de la vitrine doivent être en https', () => {
    expect(read('src/config/boutiqueShowcase.ts')).toContain("u.protocol === 'https:'");
  });
});

describe('Packs de la Boutique : catalogue du Fondateur, masqués par défaut, achat réel', () => {
  const read = (p: string) => require('fs').readFileSync(require('path').resolve(__dirname, '../../', p), 'utf8');
  it('le serveur recalcule le prix et livre de vrais droits datés, une seule fois', () => {
    const s = read('server.ts') + read('server/wallet/saspayDeps.ts') + read('server/wallet/walletRoutes.ts');
    expect(s).toContain('type === "SHOP_PACK"');
    expect(s).toContain('pack.status !== "ACTIVE"');
    expect(s).toContain('isStudentEmail(authUser?.email)');
    expect(s).toContain('intent.type === "SHOP_PACK"');
    expect(s).toContain('PACK_COMPONENTS as any');
  });
  it('la Boutique offre le menu ⋯ de statut ; les packs et leur gestion (Fondateur) sont dans Offres & abonnements', () => {
    const b = read('src/components/Views/BoutiqueView.tsx');
    expect(b).toContain('setModuleStatus(moduleId');
    expect(b).toMatch(/\{isFounder && moduleId && \(/);
    expect(b).not.toContain('<PacksSection');
    expect(b).not.toContain('PacksManager');
    const o = read('src/components/OffersPage.tsx');
    expect(o).toContain('{isSuperFounder && <PacksManager');
    expect(o).toContain("action: 'shop_pack'");
  });
  it('les packs de départ sont masqués et les avantages viennent des composants réels', () => {
    const c = read('src/config/shopPacks.ts');
    expect(c).toContain('export const DEFAULT_PACKS');
    expect(c).toContain('packBenefits');
    expect(c).not.toMatch(/status: 'ACTIVE', components/);
  });
});

describe('Boutique du profil = spécifique au profil', () => {
  const profile = fs.readFileSync('src/components/Views/ProfileView.tsx', 'utf8');
  const grande = fs.readFileSync('src/components/profile/GrandeBoutiqueModal.tsx', 'utf8');
  it('ne montre pas Raphaël dans la boutique du profil', () => {
    expect(profile).not.toContain('GrandeBoutiqueModal');
    expect(profile).toContain('StyleShopModal');
    expect(grande).toContain('allowRaphael && (');
  });
  it('ne contient plus le Numéro de Veilleur dans le profil', () => {
    expect(profile).not.toContain('CustomWatcherNumberModal');
    expect(profile).not.toContain('Changer mon numéro');
  });
});

describe('Boutique : mode Fondateur/utilisateur, rayons séparés, menu ⋯ compact', () => {
  const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
  const m = fs.readFileSync('src/components/Views/StatusDotsMenu.tsx', 'utf8');
  const g = fs.readFileSync('src/components/profile/GrandeBoutiqueModal.tsx', 'utf8');
  it('interrupteur Fondateur / utilisateur', () => {
    expect(b).toContain('useFounderModeActive');
    expect(b).toContain('const isFounder = realFounder && founderView');
  });
  it('chaque rayon s\'ouvre seul', () => {
    expect(b).toContain('single');
    expect(g).toContain('single = false');
  });
  it('menu ⋯ placé dans l\'écran (jamais coupé)', () => {
    expect(m).toContain("position: 'fixed'");
    expect(m).toContain('window.innerWidth');
  });
  it('images des rayons pilotées par le Fondateur', () => {
    expect(b).toContain('showcase.tileImages');
  });
});

describe('Boutique : image téléversée et mise en tendance par rayon', () => {
  const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
  const a = fs.readFileSync('src/components/Views/showcaseActions.ts', 'utf8');
  it('menu ⋯ : changer l\'image et mettre en tendance', () => {
    expect(b).toContain('Mettre en tendance');
    expect(b).toContain('tile-image-input');
    expect(a).toContain("'announcements/images'");
    expect(a).toContain('toggleTrending');
  });
});

describe('Jetons : packs normaux (5 F) et promotions séparés', () => {
  const m = fs.readFileSync('src/components/Wallet/CosmeticTokenSatchelModal.tsx', 'utf8');
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/avatars/avatarCatalog.ts', 'utf8');
  const bt = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
  it('deux catégories dans l\'écran des jetons', () => {
    expect(m).toContain('satchel-tab-');
    expect(m).toContain('isPromoPack');
  });
  it('le serveur ajoute les packs normaux une fois', () => {
    expect(srv).toMatch(/tokenPacksNormalSeed\d/);
  });
  it('mode utilisateur : un module masqué disparaît même pour le Fondateur', () => {
    expect(bt).toContain("st !== 'HIDDEN' && st !== 'INACTIVE'");
  });
});

describe('Rayon Raphaël : un seul défilement', () => {
  it('la boutique intégrée ne crée pas un 2e défilement', () => {
    const r = fs.readFileSync('src/components/Copilot/RaphaelSkillShopModal.tsx', 'utf8');
    expect(r).toContain("embedded ? '' : 'flex-1 overflow-y-auto overscroll-contain'");
  });
});

describe('Boutique : pas d\'abonnements en doublon, petit rond doré au clic', () => {
  const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
  const g = fs.readFileSync('src/components/profile/GrandeBoutiqueModal.tsx', 'utf8');
  it('plus de tuiles Offres / Mes abonnements', () => {
    expect(b).not.toContain("id: 'offers'");
    expect(b).not.toContain("id: 'manage'");
    expect(b).not.toContain('ManageSubscriptionsPage');
  });
  it('rond doré au clic et à l\'ouverture d\'un rayon', () => {
    expect(b).toContain('tile-spinner');
    expect(g).toContain('grande-boutique-loading');
    expect(g).toContain('sm:h-[85vh]');
  });
});

describe('Raphaël : compétences en liste compacte + fiche centrée', () => {
  const r = fs.readFileSync('src/components/Copilot/RaphaelSkillShopModal.tsx', 'utf8');
  it('liste = nom + prix, fiche au milieu avec Acheter / Annuler', () => {
    expect(r).toContain('raphael-skill-list');
    expect(r).toContain('raphael-skill-detail');
    expect(r).toContain('raphael-skill-buy');
    expect(r).toContain('items-center justify-center');
  });
  it('un seul achat, pas de double confirmation', () => {
    expect(r).not.toContain('Valider & Débloquer');
  });
});

describe('Jetons offerts (bonus) sur les packs', () => {
  it('le serveur crédite jetons + bonus et le client affiche le bonus', () => {
    const sp = fs.readFileSync('server/saspay.ts', 'utf8');
    const m = fs.readFileSync('src/components/Wallet/CosmeticTokenSatchelModal.tsx', 'utf8');
    expect(sp).toContain('packTotalTokens(pack as any)');
    expect(m).toContain('expectedTokens: packTotalTokens(selectedPack)');
    expect(m).not.toContain('satchel-bonus-');
    expect(m).not.toContain('1 jeton =');
    expect(m).toContain("dp.id.startsWith('normal_')");
  });
});

describe('Frais de 5 % sur les jetons et notification de reçu partout', () => {
  const sp = fs.readFileSync('server/saspay.ts', 'utf8');
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wallet/saspayDeps.ts', 'utf8');
  const m = fs.readFileSync('src/components/Wallet/CosmeticTokenSatchelModal.tsx', 'utf8');
  it('le serveur recalcule le prix payé (net + frais) pour les jetons', () => {
    expect(sp).toContain('addPaymentFees(netPriceXof)');
    expect(sp).toContain('netPriceXof,');
  });
  it('l\'écran affiche le prix payé et la réduction recalculée', () => {
    expect(m).toContain('tokenPackPricing(pack)');
    expect(m).toContain('addPaymentFees(selectedEffectivePrice)');
  });
  it('notification d\'achat pour offres, pack sécurité et jetons', () => {
    expect(srv).toContain('async function notifyPurchase');
    expect(srv).toContain('void notifyPurchase(adminDb, info.uid, info.orderId, "Pack Sécurité activé.")');
    expect(srv).toContain('void notifyPurchase(adminDb, String(order?.uid');
  });
});

describe('Notifications : Famille à part, bouton dans l\'en-tête', () => {
  it('bouton Famille, liste générale sans famille, lien direct depuis le téléphone', () => {
    const i = fs.readFileSync('src/components/Views/InboxView.tsx', 'utf8');
    expect(i).toContain('inbox-family-button');
    expect(i).toContain('if (isFamilyNotification(n)) return false;');
    expect(fs.readFileSync('server/family/tripAlerts.ts', 'utf8')).toContain('filter=family');
    expect(fs.readFileSync('server/family/elders.ts', 'utf8')).toContain('filter=family');
    expect(fs.readFileSync('src/App.tsx', 'utf8')).toContain("afrisos_inbox_filter");
  });
});

describe('Page Famille : cloche de notifications dédiée', () => {
  it('la cloche est dans l\'en-tête Famille et ne montre que la famille', () => {
    expect(fs.readFileSync('src/components/Views/FamilyDashboardView.tsx', 'utf8')).toContain('<FamilyNotificationsButton />');
    const b = fs.readFileSync('src/components/Family/FamilyNotificationsButton.tsx', 'utf8');
    expect(b).toContain('isFamilyNotification');
    expect(b).toContain('family-bell');
  });
});

describe('Raphaël par branches ; Boutique sans répétition', () => {
  it('compétences classées par les 5 branches avec les icônes de l\'arbre', () => {
    const r = fs.readFileSync('src/components/Copilot/RaphaelSkillShopModal.tsx', 'utf8');
    const v = fs.readFileSync('src/components/Copilot/raphaelSkillVisuals.ts', 'utf8');
    expect(r).toContain('raphael-branch-');
    for (const b of ['mobility', 'safety', 'community', 'voice', 'cognition']) expect(v).toContain(`id: '${b}'`);
    expect(v).toContain('spatial_intelligence: Compass');
  });
  it('Tendances = choix du Fondateur seulement, sans doublon en dessous', () => {
    const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
    expect(b).not.toContain("key: `auto-");
    expect(b).toContain('TrendingPosters');
    expect(b).toContain('DEFAULT_POSTERS');
  });
});

describe('Tendances = affiches qui défilent seules', () => {
  it('3-4 affiches, défilement automatique, points, pause au toucher', () => {
    const t = fs.readFileSync('src/components/Views/TrendingPosters.tsx', 'utf8');
    expect(t).toContain('AUTOPLAY_MS');
    expect(t).toContain('PAUSE_AFTER_TOUCH_MS');
    expect(t).toContain('prefers-reduced-motion');
    expect(t).toContain('snap-mandatory');
    const c = fs.readFileSync('src/config/boutiqueShowcase.ts', 'utf8');
    expect(c).toContain('poster_avatars');
    expect(c).toContain('poster_raphael');
    expect(c).toContain('poster_watcher');
  });
});

describe('Pro SaaS étape 1 : consentement GPS des employés', () => {
  const routes = fs.readFileSync('server/pro/fleetRoutes.ts', 'utf8');
  const dash = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
  it('le serveur refuse de stocker une position sans accord', () => {
    expect(routes).toContain('/api/pro/consent');
    expect(routes).toContain('gpsConsentGiven');
    expect(routes).toContain('needsConsent');
    expect(routes).toContain('consentedIds');
  });
  it("l'interface demande l'accord et n'invente plus de position", () => {
    expect(dash).toContain('gps-consent-modal');
    expect(dash).toContain('gps-consent-withdraw');
    expect(dash).not.toContain('5.3484, lng = -4.0197');
  });
});

describe('Pro SaaS étape 2 : rôle Lecteur appliqué par le serveur', () => {
  const routes = fs.readFileSync('server/pro/fleetRoutes.ts', 'utf8');
  it('LECTEUR autorisé comme rôle et bloqué sur service, accord GPS et alertes', () => {
    expect(routes).toContain('"LECTEUR"');
    expect((routes.match(/READ_ONLY_ERROR/g) || []).length).toBeGreaterThanOrEqual(4);
  });
});

describe('Pro SaaS étape 2 : invitation avec rôle Lecteur', () => {
  it("l'invitation serveur accepte LECTEUR et le formulaire le propose", () => {
    const srv2 = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/pro/proBusiness.ts', 'utf8');
    const modals = fs.readFileSync('src/components/pro/ProModals.tsx', 'utf8');
    expect(srv2).toContain('["ADMIN", "FIELD_ORGANIZER", "MEMBER", "LECTEUR"]');
    expect(modals).toContain('value="LECTEUR"');
    expect(modals).toContain('role-help');
  });
});

describe('Pro SaaS étape 3 : écrans par rôle, rapport mensuel, simulateur de rôle', () => {
  const dash3 = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
  it('le rapport mensuel est réservé au propriétaire et à l’administrateur', () => {
    expect(dash3).toContain('<ProMonthlyReport');
    expect(dash3).toContain("(myRole === 'OWNER' || myRole === 'ADMIN') && (");
  });
  it('chaque rôle a son écran d’accueil', () => {
    for (const id of ['agent-home-card', 'reader-home-note', 'field-home-card']) expect(dash3).toContain(id);
  });
  it('le fondateur peut changer de rôle en mode test', () => {
    expect(dash3).toContain('isTestMode && <ProRoleSwitcher');
    const sw = fs.readFileSync('src/components/pro/ProRoleSwitcher.tsx', 'utf8');
    for (const r of ['OWNER', 'ADMIN', 'FIELD_ORGANIZER', 'MEMBER', 'LECTEUR']) expect(sw).toContain(r);
  });
});

describe('Pro SaaS étape 4 : facturation et renouvellement en un clic', () => {
  const card = fs.readFileSync('src/components/pro/ProSubscriptionCard.tsx', 'utf8');
  const inv = fs.readFileSync('src/components/pro/ProInvoices.tsx', 'utf8');
  const dash4 = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
  it('le renouvellement passe par SasPay avec prix net + frais, sans promesse de prélèvement automatique', () => {
    expect(card).toContain('payOfferWithSaspay');
    expect(card).toContain('priceWithFees');
    expect(card).toContain('Pas de prélèvement automatique');
    expect(card).not.toMatch(/renouvellement automatique activé/i);
  });
  it('le propriétaire seul voit le renouvellement et les factures', () => {
    expect(dash4).toContain("canRenew={myRole === 'OWNER' && !simData}");
    expect(dash4).toContain("myRole === 'OWNER' && !simData && <ProInvoices />");
  });
  it('les factures montrent net, frais et total et gèrent thème clair/sombre', () => {
    expect(inv).toContain('frais de paiement');
    expect(inv).toContain('dark:text-white');
    expect(inv).toContain('dark:bg-[#0A0D14]');
  });
});

describe('Pro SaaS étape 5 : avantages réellement livrés', () => {
  it('les zones à risque dépendent du forfait et du rayon', () => {
    const d = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
    const m = fs.readFileSync('src/components/pro/ProMapTab.tsx', 'utf8');
    expect(d).toContain("hasFeature(effectivePlanId, 'canAccessAdvancedZones')");
    expect(d).toContain('radiusKm={radiusKm}');
    expect(m).toContain('withinRadiusOfAny');
  });
  it('les forfaits ne promettent plus d’alertes routières en temps réel', () => {
    const b = fs.readFileSync('src/config/businessPlans.ts', 'utf8');
    expect(b).not.toContain('alertes routières en temps réel');
  });
});

describe('Espace Pro : choix Chauffeur indépendant ou Entreprise', () => {
  const srvC = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/pro/proBusiness.ts', 'utf8');
  const modalC = fs.readFileSync('src/components/pro/ProModals.tsx', 'utf8');
  const dashC = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
  it('le serveur enregistre le type de compte et interdit les membres à un chauffeur seul', () => {
    expect(srvC).toContain('accountType,');
    expect(srvC).toContain('Un compte chauffeur indépendant n\'a pas d\'équipe');
  });
  it('le formulaire propose le choix et l\'accueil chauffeur existe', () => {
    expect(modalC).toContain('account-type-choice');
    expect(dashC).toContain('chauffeur-home-card');
    expect(dashC).toContain('if (isChauffeur) return tab.id !== \'equipe\'');
  });
});

describe('Pass Sentinelle : mise en avant réelle', () => {
  it('à gravité égale, les signalements du Pass passent en premier', () => {
    const sv = fs.readFileSync('src/components/Views/SentinelView.tsx', 'utf8');
    expect(sv).toContain('Mise en avant du Pass Sentinelle');
    expect(sv).toContain('pB - pA');
  });
});

describe('Pack Communauté : forfait réel', () => {
  const plans = fs.readFileSync('src/config/businessPlans.ts', 'utf8');
  const offers = fs.readFileSync('src/components/OffersPage.tsx', 'utf8');
  const limits = fs.readFileSync('src/shared/proLimits.ts', 'utf8');
  const server4 = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wallet/commerceRoutes.ts', 'utf8');
  it('le forfait existe côté serveur et côté offres', () => {
    expect(plans).toContain("id: 'COMMUNAUTE'");
    expect(server4).toContain('"COMMUNAUTE", "PRO", "ENTERPRISE"');
    expect(offers).toContain("o.id === 'pack_communaute' ? 'COMMUNAUTE'");
    expect(offers).not.toContain("price: 'Bientôt',\n      Icon: Users,\n      action: 'none'");
  });
  it('les capacités restent cohérentes : Communauté < Pro < Ultra', () => {
    expect(limits).toContain('maxMembers: 15');
    expect(limits).toContain('maxMembers: 35');
    expect(limits).toContain('maxMembers: 100');
  });
});

describe('Prix de lancement Pro : compteur réel tenu par le serveur', () => {
  const srvL = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/avatars/avatarCatalog.ts', 'utf8') + fs.readFileSync('server/wallet/walletRoutes.ts', 'utf8') + fs.readFileSync('server/wallet/saspayDeps.ts', 'utf8');
  const lp = fs.readFileSync('src/config/launchPricing.ts', 'utf8');
  const modalL = fs.readFileSync('src/components/SubscriptionPlansModal.tsx', 'utf8');
  it('le serveur recalcule le prix et compte chaque achat', () => {
    expect(lp).toContain('limit: 50');
    expect(srvL).toContain('/api/pricing/launch');
    expect(srvL).toContain('FieldValue.increment(1)');
    expect(srvL).toContain('planNetXof(');
  });
  it('l’affichage montre le vrai nombre de places restantes', () => {
    expect(modalL).toContain('Prix de lancement : il reste');
    expect(modalL).toContain('launchInfo.remaining');
  });
});

describe('Prix de lancement : le hook est dans le composant qui affiche le prix', () => {
  it('RayonOffers déclare launchOffers avant de l’utiliser', () => {
    const o = fs.readFileSync('src/components/OffersPage.tsx', 'utf8');
    const iComp = o.indexOf('export const RayonOffers');
    const iHook = o.indexOf('const launchOffers = useLaunchPricing();');
    const iUse = o.indexOf('launchOffers?.PRO?.active');
    expect(iHook).toBeGreaterThan(iComp);
    expect(iUse).toBeGreaterThan(iHook);
    expect(o.match(/useLaunchPricing\(\)/g)?.length).toBe(1);
  });
});

describe('Correctifs issus de la relecture Pro', () => {
  const srvR = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wallet/saspayDeps.ts', 'utf8');
  const routesR = fs.readFileSync('server/pro/fleetRoutes.ts', 'utf8');
  const dashR = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
  const mapR = fs.readFileSync('src/components/pro/ProMapTab.tsx', 'utf8');
  it('le bouton de service de la carte ne saute plus la demande d’accord', () => {
    expect(mapR).toContain('onClick={() => onToggleDuty()}');
  });
  it('plus de fausse position pour les alertes de flotte', () => {
    expect(dashR).not.toContain('lat: 5.3484, lng: -4.0197');
  });
  it('un chauffeur indépendant ne peut pas être rejoint par code', () => {
    expect(routesR).toContain('SOLO_ACCOUNT');
  });
  it('le prix de lancement ne s’applique pas au renouvellement', () => {
    expect(srvR).toContain('isRenewal');
    expect(srvR).toContain('Lecture impossible : on ne propose pas le prix de lancement');
  });
});

describe('Chasseur d’arnaque phase 1 : moteur, comptage par personnes, textes honnêtes', () => {
  const eng = fs.readFileSync('src/shared/scamEngine.ts', 'utf8');
  const srvS = fs.readFileSync('server.ts', 'utf8');
  const uiS = fs.readFileSync('src/components/Views/ScamReportView.tsx', 'utf8');
  it('le moteur détecte liens raccourcis sans http, noms déguisés, faux proche et fausse vente', () => {
    for (const id of ['url_lookalike', 'url_user_content', 'family_in_distress', 'fake_sale', 'gift_fee']) expect(eng).toContain(id);
    expect(eng).toContain('bit\\.ly');
  });
  it('les signalements en attente comptent des personnes et ne changent pas le niveau', () => {
    expect(srvS).toContain('pendingPeople');
    expect(srvS).toContain("cela n'augmente pas le niveau");
    expect(srvS).not.toContain('community_pending_many');
  });
  it('les textes ne promettent plus un hash ni une validation manuelle avant recoupement', () => {
    expect(uiS).not.toContain('hash SHA-256');
    expect(uiS).toContain('scam-summary');
  });
});

describe('Chasseur d\'arnaque - phase 2 (sources externes)', () => {
  it('le serveur consulte les sources externes sans jamais bloquer', () => {
    const srv = fs.readFileSync('server.ts', 'utf8');
    expect(srv).toContain('checkLinkIntel(analysis.urls)');
    const intel = fs.readFileSync('server/scam/linkIntel.ts', 'utf8');
    expect(intel).toContain('GOOGLE_SAFE_BROWSING_API_KEY');
    expect(intel).toContain('URLHAUS_AUTH_KEY');
    expect(intel).toContain('unavailable');
  });
  it('l\'écran affiche le nombre de sources et ne promet pas la sécurité', () => {
    const v = fs.readFileSync('src/components/Views/ScamReportView.tsx', 'utf8');
    expect(v).toContain('scam-sources');
    expect(v).toContain("jamais une garantie");
  });
});

describe('Menu latéral - sections repliables', () => {
  it('les 4 sections se plient et seule la sécurité est ouverte au départ', () => {
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    for (const k of ['security', 'discovery', 'myspace', 'support']) {
      expect(d).toContain(`drawer-section-toggle-${k}`);
    }
    expect(d).toContain('security: true, discovery: false, myspace: false, support: true');
  });
});

describe('Chasseur d\'arnaque - phase 3', () => {
  it('partage, QR, arnaque du moment et prévenir un proche', () => {
    const v = fs.readFileSync('src/components/Views/ScamReportView.tsx', 'utf8');
    for (const k of ['afrisos_scam_share', 'scam-trending', 'scam-qr-scan', 'scam-warn-relative', '/api/scam/trending']) expect(v).toContain(k);
    expect(fs.readFileSync('public/manifest.json', 'utf8')).toContain('share_target');
    expect(fs.readFileSync('src/App.tsx', 'utf8')).toContain('scam-share');
    expect(fs.readFileSync('server/scam/scamCitizenRoutes.ts', 'utf8')).toContain('/api/scam/trending');
  });
});

describe('Pack Sécurité - fenêtre d\'achat et carrousel', () => {
  it('la confirmation s\'ouvre au centre et les packs défilent à l\'horizontale', () => {
    const m = fs.readFileSync('src/components/SecurityPackModal.tsx', 'utf8');
    expect(m).toContain('pack-confirm-overlay');
    expect(m).toContain('createPortal');
    expect(m).toContain('pack-carousel');
  });
  it('les enfants du menu latéral sont décalés vers la droite', () => {
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    expect(d).toContain('ml-4 pl-2 border-l');
  });
});

describe('Page favorite de la barre du bas', () => {
  it('un seul emplacement libre, suivi par le compte, Profil quitte l\'en-tête', () => {
    const cfg = fs.readFileSync('src/config/navSlot.ts', 'utf8');
    expect(cfg).toContain("DEFAULT_NAV_SLOT: NavSlotId = 'missing_persons'");
    expect(fs.readFileSync('src/utils/storage.ts', 'utf8')).toContain('navSlotV2: normalizeNavSlot(effectivePrefs.appPrefs.navSlot');
    const nav = fs.readFileSync('src/components/Navigation/BottomNav.tsx', 'utf8');
    expect(nav).toContain('onOpenNavSlot');
    expect(nav).toContain("onTabChange('home')");
    expect(nav).toContain("onTabChange('map')");
    expect(nav).toContain("onTabChange('alerts')");
    expect(fs.readFileSync('src/components/Navigation/Header.tsx', 'utf8')).toContain('profileInBottomBar');
    expect(fs.readFileSync('src/components/Views/SettingsView.tsx', 'utf8')).toContain('settings-nav-slot-section');
  });
});

describe('Mode utilisateur du fondateur = citoyen normal', () => {
  it('le menu et les pays ne dépendent plus du rôle seul, mais du Mode Fondateur', () => {
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    expect(d).toContain('const effectiveIsSuperFounder = Boolean(isSuperFounder || registryIsSuperFounder);');
    const c = fs.readFileSync('src/context/CountryRegistryContext.tsx', 'utf8');
    expect(c).toContain('if (!founderModeActive) return false;');
  });
  it('le bouton de mode est tout en bas de Paramètres', () => {
    const f = fs.readFileSync('src/components/founder/FounderModeSwitch.tsx', 'utf8');
    expect(f).toContain('data-testid="founder-mode-switch"');
  });
});

describe('Paramètres : bouton de mode en bas, ajouter une page aux Actions rapides', () => {
  it('le bouton du Mode Fondateur est dans la zone qui défile, tout à la fin', () => {
    const s = fs.readFileSync('src/components/Views/SettingsView.tsx', 'utf8');
    expect(s.split('<FounderModeSwitch />').length - 1).toBe(1);
    const iSwitch = s.indexOf('<FounderModeSwitch />');
    const iPicker = s.indexOf('SÉLECTEUR DE POLICE');
    expect(iSwitch).toBeGreaterThan(0);
    expect(iSwitch).toBeLessThan(iPicker);
  });
  it('Ajouter une page : popup au centre, une page remplace un des 4 raccourcis', () => {
    const s = fs.readFileSync('src/components/Views/SettingsView.tsx', 'utf8');
    expect(s).toContain('quick-action-add-page');
    expect(s).toContain('quick-action-add-overlay');
    expect(s).toContain('quickActionsReplace');
    const h = fs.readFileSync('src/components/Views/HomeView.tsx', 'utf8');
    expect(h).toContain('onOpenPage');
    expect(h).toContain('pillsWithReplacements');
    expect(fs.readFileSync('src/config/quickPages.ts', 'utf8')).toContain("QUICK_ORIGINAL_IDS = ['raphael_ia', 'family', 'trip_protection', 'services']");
  });
  it('page ouverte depuis la barre du bas : moins d\'espace vide en haut', () => {
    expect(fs.readFileSync('src/components/Navigation/PageHeader.tsx', 'utf8')).toContain("calc(-1 * var(--page-pad, 0px))");
  });
});

describe('Retour vers une page favorite de la barre du bas', () => {
  it('le retour retrouve l\'en-tête de l\'accueil (et non l\'en-tête propre de la page)', () => {
    const a = fs.readFileSync('src/App.tsx', 'utf8');
    expect(a).toContain('slotView?: string;');
    expect(a).toContain('setSlotViewOpen(prevState.slotView ?? null);');
    expect(a).toContain('{ ...e, slotView: target }');
  });
});

describe('Espace Pro : taille du texte au choix', () => {
  it('réglage dans Paramètres de l\'équipe, suivi par le compte, appliqué au tableau de bord', () => {
    expect(fs.readFileSync('src/components/pro/ProSettings.tsx', 'utf8')).toContain('pro-text-scale');
    expect(fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8')).toContain('proTextZoom(proTextScale)');
    expect(fs.readFileSync('src/utils/storage.ts', 'utf8')).toContain('proTextScale: normalizeProTextScale(prefs.proTextScale');
    expect(fs.readFileSync('src/config/proTextScale.ts', 'utf8')).toContain("DEFAULT_PRO_TEXT_SCALE: ProTextScale = 'normal'");
  });
});

describe('Bienvenue : les 3 étapes en page complète, avec Passer', () => {
  it('page complète, points de progression, Passer toujours visible', () => {
    const c = fs.readFileSync('src/components/WelcomeSetupCard.tsx', 'utf8');
    expect(c).toContain('welcome-fullpage');
    expect(c).toContain('flex flex-col bg-white dark:bg-[#0B1020]');
    expect(c).toContain('>Passer</button>');
    expect(c).toContain('z-[9500]');
  });
});

describe('Ordre : âge → politique → tutoriel', () => {
  it('le tutoriel attend la fin du consentement', () => {
    const w = fs.readFileSync('src/components/WelcomeSetupCard.tsx', 'utf8');
    const b = fs.readFileSync('src/components/LegalConsentBanner.tsx', 'utf8');
    expect(w).toContain('afrisos_consent_changed');
    expect(w).toContain('wanted && consentOk');
    expect(b).toContain('__afrisosConsent');
  });
});

describe('Page favorite sauvegardée + Sentinelles dans le menu', () => {
  it('menu : Sentinelles seulement si perdu sa place ; sauvegarde immédiate sur le compte', () => {
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    const s = fs.readFileSync('src/components/Views/SettingsView.tsx', 'utf8');
    expect(d).toContain('sentinelLostNavPlace');
    expect(d).toContain('drawer-sentinel-item');
    expect(s).toContain('savePreferences({ navSlotV2: o.id })); flushCloudSettingsSync()');
  });
});

describe('Page favorite = Profil : en-tête de l\'application conservé', () => {
  it('slotEmbedded gère aussi les onglets (tab:...)', () => {
    const a = fs.readFileSync('src/App.tsx', 'utf8');
    expect(a).toContain("slotViewOpen.startsWith('tab:')");
    expect(a).toContain('setSlotViewOpen(target);');
  });
});

describe('Page favorite : « Offres » retirée (fenêtre, pas d\'en-tête de l\'app)', () => {
  it('Offres n\'est plus un choix', () => {
    const c = fs.readFileSync('src/config/navSlot.ts', 'utf8');
    expect(c).not.toContain("id: 'monetization'");
  });
});

describe('Page favorite : « Espace Pro » retiré', () => {
  it('Espace Pro n\'est plus un choix', () => {
    const c = fs.readFileSync('src/config/navSlot.ts', 'utf8');
    expect(c).not.toContain("id: 'pro_dashboard'");
  });
});

describe('Remerciement pour signalement d\'arnaque validé', () => {
  it('notification envoyée au signaleur, une seule fois, seulement si VALIDATED', () => {
    const s = fs.readFileSync('server/scam/scamAdminRoutes.ts', 'utf8');
    expect(s).toContain('scam_validated_${reportId}');
    expect(s).toContain("kind: \"scam_report_validated\"");
    expect(s).toContain("if (status === 'VALIDATED') {");
  });
});

describe('En-tête qui tremble au toucher', () => {
  it('le conteneur de page bloque le rebond de défilement', () => {
    const c = fs.readFileSync('src/components/Navigation/ViewScrollContainer.tsx', 'utf8');
    expect(c).toContain('overscroll-y-contain');
  });
});

describe('Sentinelles rare : invitation à mi-parcours, page réservée', () => {
  it('serveur : invitation unique, notification vers Communications, module ouvert requis', () => {
    const s = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/communications/communicationsRoutes.ts', 'utf8');
    expect(s).toContain('/api/sentinel/invitation/check');
    expect(s).toContain('isModuleStatusActive("sentinel")');
    expect(s).toContain('metCount < 2');
    expect(s).toContain('view: "communications"');
    expect(s).toContain('/api/sentinel/invitation/respond');
  });
  it('client : accès réservé, carte avec 2 boutons, seuils stricts', () => {
    const h = fs.readFileSync('src/hooks/useSentinelAccess.ts', 'utf8');
    const c = fs.readFileSync('src/components/Views/CommunicationsView.tsx', 'utf8');
    const d = fs.readFileSync('src/services/SentinelService.ts', 'utf8');
    expect(h).toContain("status === 'accepted'");
    expect(c).toContain('sentinel-invite-actions');
    expect(d).toContain('minReports: 30');
    expect(d).toContain('minAccountAgeDays: 90');
    expect(fs.readFileSync('src/components/Navigation/BottomNav.tsx', 'utf8')).toContain('useSentinelAccess');
    expect(fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8')).toContain('sentinelAccess && sentinelLostNavPlace');
  });
});

describe('Défaut pour tout le monde : Personnes disparues', () => {
  it('ancien champ navSlot ignoré, nouveau champ navSlotV2', () => {
    const s = fs.readFileSync('src/utils/storage.ts', 'utf8');
    expect(s).toContain('navSlotV2: NavSlotId');
    expect(s).not.toMatch(/\bnavSlot:/);
  });
});

describe('Chemins d\'import de navSlot intacts', () => {
  it('les imports pointent vers config/navSlot', () => {
    for (const f of ['src/utils/storage.ts', 'src/hooks/useNavSlot.ts']) {
      const c = fs.readFileSync(f, 'utf8');
      expect(c).toContain("config/navSlot'");
      expect(c).not.toContain("config/navSlotV2");
    }
  });
});

describe('Textes des jetons : vrais, clairs, publiables', () => {
  it('le texte des jetons suit les règles de l\'application et ne cite aucun taux ni pourcentage', async () => {
    const { DEFAULT_COINS_CONTENT } = await import('../services/legalDocumentsService');
    const c = DEFAULT_COINS_CONTENT.content;
    expect(c).toContain('code cadeau');
    expect(c).toContain('sauf erreur de notre part');
    expect(c).not.toMatch(/1 jeton\s*=|\d+\s*%|Wave|Orange Money|MTN|Moov/);
    expect(c).not.toContain('non transférables entre utilisateurs');
  });
  it('la page des textes légaux affiche l\'onglet Jetons seulement s\'il est publié', () => {
    const v = fs.readFileSync('src/components/Views/LegalTextView.tsx', 'utf8');
    expect(v).toContain("legalDocuments', 'coins'");
    expect(v).toContain('legal-tab-coins');
    expect(v).toContain('{coinsDoc && (');
  });
});

describe('Fiche « Personnes disparues » soumise : alerte en temps réel au Fondateur', () => {
  it('notification fondateur + push, sans donnée sensible, et ouverture sur l\'onglet dédié', () => {
    const s = fs.readFileSync('server/missing/missingPersons.ts', 'utf8');
    expect(s).toContain('missing_pending_${docRef.id}');
    expect(s).toContain('Nouvelle fiche à vérifier');
    expect(s).toContain('route=founder_missing');
    const a = fs.readFileSync('src/App.tsx', 'utf8');
    expect(a).toContain("targetRoute === 'founder_missing'");
    expect(a).toContain("setFounderInitialTab('missing-persons')");
  });
});

describe('Clic sur l\'alerte fiche : ouvre la fiche en attente', () => {
  it('filtre « en attente », fiche surlignée et visible', () => {
    const m = fs.readFileSync('src/components/founder/MissingPersonsManager.tsx', 'utf8');
    expect(m).toContain('afrisos_founder_missing_focus');
    expect(m).toContain("focusIdRef.current ? 'PENDING' : 'ALL'");
    expect(m).toContain('id={`missing-item-${item.id}`}');
    expect(fs.readFileSync('src/App.tsx', 'utf8')).toContain("urlParams.get('missingId')");
  });
});

describe('Menu : « Qui est derrière AfriSOS » en dernier bouton ; Nouvelle fiche en fenêtre centrée', () => {
  it('le bouton quitte les Paramètres et rejoint le menu latéral', () => {
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    const s = fs.readFileSync('src/components/Views/SettingsView.tsx', 'utf8');
    expect(d).toContain('drawer-about-item');
    expect(s).not.toContain('Qui est derrière AfriSOS ?');
    expect(fs.readFileSync('src/App.tsx', 'utf8')).toContain("onOpenAbout={() => openViewFromDrawer('about')}");
  });
  it('la déclaration de disparition s\'ouvre en fenêtre au centre', () => {
    const v = fs.readFileSync('src/components/Views/MissingPersonsView.tsx', 'utf8');
    expect(v).toContain('missing-declare-popup');
    expect(v).toContain('createPortal(');
    expect(v).toContain('setDeclareOpen(true)');
  });
});

describe('Espace Pro : consentement GPS renforcé', () => {
  it('texte unique avec qui voit / durée / retrait / SOS, version enregistrée', async () => {
    const m = await import('../shared/proGpsConsent');
    const all = m.GPS_CONSENT_POINTS.join(' ');
    expect(all).toContain('chefs de terrain');
    expect(all).toContain('30 jours');
    expect(all).toContain('retirer votre accord');
    expect(all).toContain('SOS');
    expect(m.GPS_CONSENT_VERSION).toBeGreaterThanOrEqual(2);
    expect(m.GPS_ALERT_TYPES_WITHOUT_CONSENT).toEqual(['SOS', 'ACCIDENT']);
  });
  it('serveur : version dans l\'accord ; position des alertes PANNE/DANGER retirée sans accord ; l\'alerte part toujours', () => {
    const s = fs.readFileSync('server/pro/fleetRoutes.ts', 'utf8');
    expect(s).toContain('version: GPS_CONSENT_VERSION');
    expect(s).toContain('GPS_ALERT_TYPES_WITHOUT_CONSENT.includes(alertType)');
    expect(s).toContain('L\'alerte elle-même part toujours');
  });
  it('client : fenêtre d\'accord détaillée et information à l\'invitation', () => {
    const v = fs.readFileSync('src/components/Views/ProDashboardView.tsx', 'utf8');
    expect(v).toContain('gps-consent-points');
    expect(v).toContain('pro-join-gps-info');
  });

  it('Menu latéral : la page de la barre du bas n\'est pas répétée, la Carte n\'y est plus, Sentinelles a son en-tête', () => {
    const fs = require('fs');
    const hook = fs.readFileSync('src/hooks/useBarSlot.ts', 'utf8');
    expect(hook).toContain('export function useBarSlot');
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    for (const id of ['family', 'trip_protection', 'explore', 'publications', 'services', 'missing_persons']) {
      expect(d).toContain(`barSlot !== '${id}'`);
    }
    expect(d).toContain('const showMap = false;');
    expect(d).toContain("const sentinelLostNavPlace = barSlot !== 'sentinel';");
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain('const sentinelAsPage');
    expect(app).toContain('title="Sentinelles"');
    expect(app).toContain('!sentinelAsPage');
    const st = fs.readFileSync('src/components/Views/SettingsView.tsx', 'utf8');
    expect(st).toContain("o.id === DEFAULT_NAV_SLOT ? ' (par défaut)'");
  });

  it('Boutique : cartes Roue à jetons et Numéro Sentinelle (réservé aux Sentinelles, module Sentinelles ouvert)', () => {
    const fs = require('fs');
    const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
    expect(b).toContain("visible('wheel_fortune')");
    expect(b).toContain("id: 'wheel'");
    expect(b).toContain("id: 'sentinel_number'");
    expect(b).toContain("isSentinelMember && visible('sentinel')");
    expect(b).toContain('data-testid="boutique-games"');
    // Numéro Sentinelle dans « Apparence et profil » (comme le Veilleur) ; la Roue seule, en une ligne tout en bas
    expect(b).toContain("cosmetics.push({ id: 'sentinel_number'");
    expect(b).toContain('data-testid="boutique-wheel"');
    expect(b.indexOf('data-testid="boutique-wheel"')).toBeGreaterThan(b.indexOf('<TokenTermsNotice />'));
    // le menu « ⋯ » de la carte Sentinelle ne doit jamais changer le statut du module Sentinelles
    expect(b).not.toContain("sentinel_number: 'sentinel'");
    const c = fs.readFileSync('src/config/boutiqueShowcase.ts', 'utf8');
    expect(c).toContain("'wheel' | 'sentinel_number'");
  });

  it('Tendances : affiches Roue et Numéro Sentinelle, et un clic ouvre directement le module', () => {
    const fs = require('fs');
    const c = fs.readFileSync('src/config/boutiqueShowcase.ts', 'utf8');
    expect(c).toContain("target: 'wheel'");
    expect(c).toContain("target: 'sentinel_number'");
    const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
    expect(b).toContain('onOpen: () => openTarget(t.target)');
    expect(b).toContain('byTarget.get(t)?.onClick()');
  });

  it('Boutique : pastille de statut lisible (couleurs fixes) et visible aussi sur Numéro Sentinelle et la Roue', () => {
    const fs = require('fs');
    const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
    expect(b).toContain('data-testid="tile-status-badge"');
    expect(b).toContain("backgroundColor: BADGE_BG[st] || '#111827', color: '#FFFFFF'");
    expect(b).not.toContain('bg-black/70 text-white text-xs font-bold');
    expect(b).toContain("c.id === 'sentinel_number' ? 'sentinel'");
  });

  it('Radar des coupures : annulation par l\'auteur, journal d\'audit, noms visibles du Fondateur', () => {
    const fs = require('fs');
    const sv = fs.readFileSync('server/outage/outageRoutes.ts', 'utf8');
    expect(sv).toContain('app.post("/api/outage/cancel"');
    expect(sv).toContain('r?.reporterId !== authUser.uid');
    expect(sv).toContain('OUTAGE_REPORTS_DELETED');
    expect(sv).toContain('OUTAGE_REPORT_CANCELLED_BY_AUTHOR');
    expect(sv).toContain('reporterName: names.get');
    const card = fs.readFileSync('src/components/shared/OutageRadarCard.tsx', 'utf8');
    expect(card).toContain('Annuler mon signalement');
    expect(card).not.toMatch(/text-\[1[01]px\]/);
    const panel = fs.readFileSync('src/components/founder/OutageAdminPanel.tsx', 'utf8');
    expect(panel).toContain('data-testid="outage-where"');
    expect(panel).toContain('data-testid="outage-reporters"');
  });

  it('Jetons de test : petit bouton à côté de Vitrine, fenêtre centrée, raison claire si indisponible', () => {
    const fs = require('fs');
    const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
    expect(b.indexOf('<FounderTestTokens />')).toBeGreaterThan(b.indexOf('showcase-edit-btn'));
    expect(b.match(/<FounderTestTokens \/>/g)?.length).toBe(1);
    const t = fs.readFileSync('src/components/founder/FounderTestTokens.tsx', 'utf8');
    expect(t).toContain('data-testid="founder-test-tokens-popup"');
    expect(t).toContain('FOUNDER_TEST_TOKENS_ENABLED = true');
    expect(t).toContain('Fondateur Suprême sur ce site');
  });

  it('Fondateur en mode utilisateur : jamais Sentinelles, page Personnes disparues à la place', () => {
    const fs = require('fs');
    const a = fs.readFileSync('src/hooks/useSentinelAccess.ts', 'utf8');
    expect(a).toContain('if (isSuperFounder) return true;');
    expect(a).toContain('if (realFounder && !founderModeActive) return false;');
    const h = fs.readFileSync('src/hooks/useBarSlot.ts', 'utf8');
    expect(h).toContain('return sentinelAccess ? \'sentinel\' : DEFAULT_NAV_SLOT;');
    const n = fs.readFileSync('src/components/Navigation/BottomNav.tsx', 'utf8');
    expect(n).toContain('const chosenSlot = useBarSlot();');
    expect(n).not.toContain("? DEFAULT_NAV_SLOT : rawChosenSlot");
  });

  it('Sentinelles n\'existe pour personne (sauf le Fondateur en mode Fondateur) tant que les conditions ne sont pas remplies (barre du haut, accueil, réglages, liens)', () => {
    const fs = require('fs');
    const top = fs.readFileSync('src/components/Navigation/TopTabBar.tsx', 'utf8');
    expect(top).toContain('const showSentinel = useSentinelAccess();');
    const home = fs.readFileSync('src/components/Views/HomeView.tsx', 'utf8');
    expect(home).toContain("(page.id !== 'sentinel' || sentinelAccessHome)");
    const st = fs.readFileSync('src/components/Views/SettingsView.tsx', 'utf8');
    expect(st).toContain("(o.id !== 'sentinel' || sentinelAccess)");
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain("activeTab === 'sentinel' && !sentinelAccessApp");
    // le garde est un hook : il doit être placé AVANT les retours anticipés du composant
    expect(app.indexOf("activeTab === 'sentinel' && !sentinelAccessApp")).toBeLessThan(app.indexOf('if (!splashDone) {'));
  });

  it('Noms cohérents : le parent « wallet » et ses sous-modules s\'appellent Boutique (plus de Wallet — XOF)', () => {
    const fs = require('fs');
    const r = fs.readFileSync('src/repositories/ModuleRegistryRepository.ts', 'utf8');
    expect(r).toContain("wallet: 'Boutique'");
    expect(r).toContain("drawer_my_space_offers: 'Offres et boutique'");
    expect((r.match(/applyForcedNames\(merged\)/g) || []).length).toBe(2);
    const d = fs.readFileSync('src/config/defaultModules.ts', 'utf8');
    expect(d).toContain("name: 'Offres et boutique'");
    expect(d).toContain("name: 'Boutique — Historique des jetons'");
    expect(d).not.toContain("name: 'Wallet — ");
    expect(fs.readFileSync('src/components/founder/FounderDeploymentCenter.tsx', 'utf8')).toContain("label: 'Finances & Boutique'");
  });

  it('Historique des jetons dans la Boutique (achats, Roue), lecture de ses propres lignes', () => {
    const fs = require('fs');
    const w = fs.readFileSync('src/services/walletService.ts', 'utf8');
    expect(w).toContain("where('uid', '==', userId)");
    expect(w).toContain("collection(db, 'tokenLedger')");
    const b = fs.readFileSync('src/components/Views/BoutiqueView.tsx', 'utf8');
    expect(b).toContain('data-testid="boutique-token-history-btn"');
    expect(b).toContain("visible('wallet_history')");
    const m = fs.readFileSync('src/components/TokenHistoryModal.tsx', 'utf8');
    expect(m).toContain("'wheel_spin', 'wheel_win'");
    expect(m).toContain('data-testid="token-history-filter-wheel"');
  });

  it('Centre de déploiement : la recherche et les filtres regardent aussi les modules rangés dans un parent', () => {
    const fs = require('fs');
    const c = fs.readFileSync('src/components/founder/FounderDeploymentCenter.tsx', 'utf8');
    expect(c).toContain('const rootOf = ');
    expect(c).toContain('family.some((x) => textMatch(x) && statusMatch(x))');
  });

  it('Textes légaux : le bandeau « non visible » disparaît une fois les jetons publiés', () => {
    const fs = require('fs');
    const c = fs.readFileSync('src/components/founder/LegalTextsManager.tsx', 'utf8');
    expect(c).toContain("activeTab === 'coins' && currentDoc?.published");
    expect(c).toContain("activeTab === 'coins' && !currentDoc?.published");
    expect(c).toContain('data-testid="coins-published-banner"');
  });

  it('Texte des jetons : plus de solde FCFA (cohérent avec la Boutique)', () => {
    const fs = require('fs');
    const t = fs.readFileSync('src/services/legalDocumentsService.ts', 'utf8');
    expect(t).not.toContain('Le crédit en FCFA de ton portefeuille');
    expect(t).toContain("AfriSOS ne conserve aucun solde en argent");
    expect(t).toContain("Lorsque cette fonction est proposée dans l'application");
  });
});

describe('Trajet : choix du lieu et boutons', () => {
  const src = fs.readFileSync('src/components/Views/TripProtectionView.tsx', 'utf8');
  it('les résultats async ne servent que pour le texte actuel', () => {
    expect(src).toContain('asyncOriginRaw.q === originQuery.trim()');
    expect(src).toContain('asyncDestRaw.q === destQuery.trim()');
  });
  it('Suivre mon trajet ouvre la carte', () => {
    const i = src.indexOf('const handleStartLiveTracking');
    expect(src.slice(i, i + 3500)).toContain('onOpenMap();');
  });
});

describe('Forfaits : le pack choisi est affiché seul', () => {
  const src = fs.readFileSync('src/components/SubscriptionPlansModal.tsx', 'utf8');
  it('filtre sur initialPlanId et permet de tout voir', () => {
    expect(src).toContain('plans-focused-note');
    expect(src).toContain('k === initialPlanId');
  });
});

describe('Dossier utilisateur : compartiments et retrait de jetons', () => {
  const ui = fs.readFileSync('src/components/founder/UserDossierModal.tsx', 'utf8');
  const srv = fs.readFileSync('server/admin/userDossier.ts', 'utf8');
  it('compartiments à défilement horizontal', () => {
    expect(ui).toContain('dossier-tabs');
    expect(ui).toContain('overflow-x-auto');
    for (const t of ['profil', 'boutique', 'activite', 'raphael', 'actions']) expect(ui).toContain(`dossier-tab-${t}`);
  });
  it('retrait de jetons : motif obligatoire, ledger et journal', () => {
    const i = srv.indexOf('/tokens/debit');
    const b = srv.slice(i, i + 3500);
    expect(b).toContain('guard(req, res)');
    expect(b).toContain('reason.length < 8');
    expect(b).toContain('founder_debit');
    expect(b).toContain('FOUNDER_TOKENS_DEBIT');
    expect(b).toContain('runTransaction');
  });
});

describe('Registre de jetons de test séparé', () => {
  const server = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wheel/wheelRoutes.ts', 'utf8');
  const blk = server.slice(server.indexOf('app.post("/api/founder/test-tokens/credit"'), server.indexOf('app.get("/api/founder/wheel/stats"'));
  it('le crédit de test ne touche jamais le solde réel', () => {
    expect(blk).toContain('doc("test")');
    expect(blk).not.toContain('doc("main")');
    expect(blk).not.toContain('doc("current")');
    expect(blk).toContain('founder_test_credit');
  });
});

describe('Sentinelles invisibles tant que les conditions ne sont pas remplies', () => {
  const rd = (p: string) => fs.readFileSync(p, 'utf8');
  it('boutique : numéro Sentinelle suit useSentinelAccess (plus de « fondateur = membre »)', () => {
    const b = rd('src/components/Views/BoutiqueView.tsx');
    expect(b).toContain('useSentinelAccess()');
    expect(b).toContain('const isSentinelMember = sentinelAccessShop;');
    expect(b).not.toContain("'LEAD_SENTINEL', 'FOUNDER'");
  });
  it('paramètres et aide : aucune mention sans accès', () => {
    expect(rd('src/components/Views/SettingsView.tsx')).toContain("sentinelAccess ? 'Accueil, Carte, Signaler au centre, Sentinelle, Notifications'");
    expect(rd('src/components/Views/HelpSupportView.tsx')).toContain("isModuleVisible('sentinel') && sentinelAccessHelp");
  });
});

describe('Solde de test : réservé au Fondateur', () => {
  it('le dossier ne montre le solde de test que pour un compte Fondateur', () => {
    const ui = fs.readFileSync('src/components/founder/UserDossierModal.tsx', 'utf8');
    const srv = fs.readFileSync('server/admin/userDossier.ts', 'utf8');
    expect(ui).toContain('protectedAcc && (data.tokenRegister?.testBalance ?? 0) > 0');
    expect(srv).toContain('const testBalance = !protectedAcc ? 0');
  });
});

describe('Code d\'entrée Fondateur : la notification n\'est « livrée » que si un appareil l\'a reçue', () => {
  it('compte réellement les envois', () => {
    const s = fs.readFileSync('server.ts', 'utf8');
    const i = s.indexOf('async function sendFounderLoginCode');
    expect(s.slice(i, i + 1800)).toContain('Number(r.sentCount || 0) > 0');
  });
});

describe('Centre de déploiement : boutons rapides et honnêtes', () => {
  it("l'échec d'enregistrement n'affiche plus « succès » et le journal ne bloque plus", () => {
    const c = fs.readFileSync('src/components/founder/FounderDeploymentCenter.tsx', 'utf8');
    const r = fs.readFileSync('src/repositories/ModuleRegistryRepository.ts', 'utf8');
    expect(c).toContain('if ((success as any)?.success) {');
    expect(r).toContain('Le journal part en parallèle');
    expect(r).not.toContain('absent après setDoc');
  });
});

describe('Tendances : couleur du titre choisie par le Fondateur + statut/visibilité alignés', () => {
  it('titre en couleur inline (lisible en thème clair), choix dans la Vitrine', () => {
    const t = fs.readFileSync('src/components/Views/TrendingPosters.tsx', 'utf8');
    const e = fs.readFileSync('src/components/Views/ShopShowcaseEditor.tsx', 'utf8');
    const c = fs.readFileSync('src/config/boutiqueShowcase.ts', 'utf8');
    expect(t).toContain("color: p.textColor || '#FFFFFF'");
    expect(e).toContain('showcase-color');
    expect(c).toContain('safeColor');
  });
  it('activer un module le rend aussi visible aux citoyens', () => {
    const r = fs.readFileSync('src/repositories/ModuleRegistryRepository.ts', 'utf8');
    expect(r).toContain('{ status, isCitizenVisible: visible }');
  });
});

describe('Avatars classés + panneau Veilleur sans bouton de visibilité', () => {
  it('trois vues : à acheter, gratuits, mes achats', () => {
    const a = fs.readFileSync('src/components/Avatars/AvatarShopModal.tsx', 'utf8');
    expect(a).toContain('avatar-shop-views');
    expect(a).toContain("useState<'sale' | 'free' | 'mine'>('sale')");
  });
  it('plus de bouton « Visibilité Citoyenne » dans le panneau Veilleur', () => {
    const w = fs.readFileSync('src/components/founder/WatcherNumbersManagerPanel.tsx', 'utf8');
    expect(w).not.toContain('Visibilité Citoyenne :');
    expect(w).toContain('Statut du Module');
  });
});

describe('Catalogue avatars : grille de prix + motifs africains', () => {
  const src = fs.readFileSync('src/config/avatarShop.ts', 'utf8');
  it('grille par type et rareté, prix gratuits inchangés', () => {
    expect(src).toContain('export const AVATAR_PRICE_GRID');
    expect(src).toContain("item.tier === 'PREMIUM' ? { ...item, priceTokens: gridPriceFor");
  });
  it('nouveaux motifs pagne / kenté / bogolan, sans dasharray (retiré par le nettoyeur)', () => {
    for (const id of ['frame-wax-soleil', 'frame-bogolan', 'frame-kente', 'frame-pagne-royal', 'aura-pagne-vibrant', 'acc-bandeau-pagne', 'acc-couronne-royale']) expect(src).toContain(`id: '${id}'`);
    const i = src.indexOf('const PAGNE_ITEMS');
    expect(src.slice(i, i + 9000)).not.toContain('dasharray');
  });
  it("le serveur n'écrase les prix que sur demande explicite", () => {
    const s = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/avatars/avatarCatalog.ts', 'utf8');
    expect(s).toContain('req.body?.applyPriceGrid === true');
    expect(fs.readFileSync('src/components/founder/FinanceCenter.tsx', 'utf8')).toContain('avatar-apply-price-grid');
  });
});

describe('Tendances : étiquette lisible sur toute image', () => {
  it('fond sombre en style inline (le thème clair ne le blanchit plus)', () => {
    const t = fs.readFileSync('src/components/Views/TrendingPosters.tsx', 'utf8');
    expect(t).toContain("background: 'rgba(0,0,0,0.55)'");
  });
});

describe('Offres promotionnelles : une seule fois par personne', () => {
  it('le serveur refuse un 2e achat et marque la promo utilisée', () => {
    const s = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wallet/walletRoutes.ts', 'utf8');
    expect(s).toContain('PROMO_ALREADY_USED');
    expect(s).toContain('collection("promoPurchases").doc(cleanPackId)');
    expect(s).toContain('if (isPromoPackOnce && promoUsedSnap.exists)');
  });
  it("l'écran cache les promos déjà achetées", () => {
    const m = fs.readFileSync('src/components/Wallet/CosmeticTokenSatchelModal.tsx', 'utf8');
    expect(m).toContain('isPromoPack(p) && usedPackIds.has(p.id)');
    expect(m).toContain("where('type', '==', 'wallet_buy')");
  });
});

describe('Promotions : la rubrique disparaît quand il n\'y en a plus', () => {
  it("pas d'onglet Promotions sans promo, retour aux packs normaux", () => {
    const m = fs.readFileSync('src/components/Wallet/CosmeticTokenSatchelModal.tsx', 'utf8');
    expect(m).toContain('if (promoCount === 0) return null;');
    expect(m).toContain("setPackTab('NORMAL')");
  });
});

describe("Code d'entrée Fondateur : la notification vise le Fondateur qui se connecte", () => {
  it('le serveur transmet son identifiant (plus de dépendance au rôle Firestore)', () => {
    const g = fs.readFileSync('server/security/founderGate.ts', 'utf8');
    const s = fs.readFileSync('server.ts', 'utf8');
    expect(g).toContain('deps.sendLoginCode(code, founder.uid)');
    expect(s).toContain('{ uid: founderUid, supremeFounder: true }');
  });
});

describe('Solde de test visible pour le Fondateur', () => {
  it('lit tokenWallet/test et l\'affiche (bouton + fenêtre)', () => {
    const f = fs.readFileSync('src/components/founder/FounderTestTokens.tsx', 'utf8');
    expect(f).toContain("'tokenWallet', 'test'");
    expect(f).toContain('founder-test-balance');
  });
});

describe('Remise à zéro du solde de test', () => {
  it('serveur (mêmes protections que le crédit, solde réel intact) et bouton', () => {
    const s = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/wheel/wheelRoutes.ts', 'utf8');
    const i = s.indexOf('/api/founder/test-tokens/reset');
    const b = s.slice(i, i + 1800);
    expect(b).toContain('testTokensGate(req, res)');
    expect(b).toContain('checkTestCode');
    expect(b).toContain('doc("test")');
    expect(b).not.toContain('doc("main")');
    expect(fs.readFileSync('src/components/founder/FounderTestTokens.tsx', 'utf8')).toContain('founder-test-reset');
  });
});

describe('Auras « énergie » (style manga) et accessoires en pause', () => {
  it('6 auras animées originales, sans dasharray', () => {
    const src = fs.readFileSync('src/config/avatarShop.ts', 'utf8');
    for (const id of ['aura-flamme-combat', 'aura-eclair-spirituel', 'aura-cyclone', 'aura-rayons-divins', 'aura-petales-vent', 'aura-chakra']) expect(src).toContain(`id: '${id}'`);
    const i = src.indexOf('const ENERGY_AURAS');
    expect(src.slice(i, i + 9000)).not.toContain('dasharray');
    expect(src).toContain('...PAGNE_ITEMS, ...ENERGY_AURAS');
  });
  it("l'onglet Accessoires n'est plus proposé dans la boutique", () => {
    const a = fs.readFileSync('src/components/Avatars/AvatarShopModal.tsx', 'utf8');
    expect(a).toContain("(['AVATAR', 'FRAME', 'AURA'] as const)");
  });
});

describe('8 auras énergie supplémentaires (feu, foudre, ki)', () => {
  it('ajoutées au catalogue', () => {
    const src = fs.readFileSync('src/config/avatarShop.ts', 'utf8');
    for (const id of ['aura-feu-sacre', 'aura-flamme-bleue', 'aura-flamme-noire', 'aura-foudre-doree', 'aura-foudre-pourpre', 'aura-ki-blanc', 'aura-ki-ecarlate', 'aura-ki-supreme']) expect(src).toContain(`'${id}'`);
    expect(src).toContain('...ENERGY_AURAS, ...MORE_ENERGY_AURAS');
    const i = src.indexOf('const flameAura');
    expect(src.slice(i, i + 6500)).not.toContain('dasharray');
  });
});

describe('Nouveaux prix : Style ×2, vérification photo 80 jetons, tour de Roue 50 jetons', () => {
  it('les prix sont appliqués partout', async () => {
    const { STYLE_CATALOG } = await import('../shared/styleShop');
    expect(STYLE_CATALOG.find((i) => i.id === 'nc_or')!.price).toBe(40);
    expect(STYLE_CATALOG.find((i) => i.id === 'wp_fete')!.price).toBe(440);
    const { WHEEL_DEFAULTS } = await import('../shared/wheelFortune');
    expect(WHEEL_DEFAULTS.cost).toBe(50);
    expect(read('server/scam/photoCheck.ts')).toContain('SCAM_PHOTO_COST_TOKENS = 80');
    expect(read('src/components/Views/ScamReportView.tsx')).toContain('Vérifier une capture · 80 jetons');
  });
});

describe('Réduction de bienvenue (3 premiers achats) et nouveaux lots de la Roue', () => {
  it('le calcul de la réduction : 3 achats à −20 %, puis prix normal', async () => {
    const { perkPrice, perkRemaining } = await import('../shared/firstPurchasePerk');
    expect(perkPrice(100, 0)).toBe(80);
    expect(perkPrice(100, 2)).toBe(80);
    expect(perkPrice(100, 3)).toBe(100);
    expect(perkPrice(0, 0)).toBe(0);
    expect(perkPrice(1, 0)).toBeGreaterThanOrEqual(1);
    expect(perkRemaining(0)).toBe(3);
    expect(perkRemaining(5)).toBe(0);
  });
  it('le serveur applique la réduction à la boutique de style et à celle des avatars, et compte les achats', () => {
    const s = read('server.ts') + read('server/style/styleShop.ts') + read('server/avatars/avatarPurchases.ts');
    expect(s).toContain('/api/shop/first-purchase-perk');
    expect((s.match(/shopPerks/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(s).toContain('const paid = perkPrice(price, perkUsed)');
    expect(s).toContain('const paidTokens = perkPrice(priceTokens, perkUsed)');
  });
  it('les deux boutiques affichent le bandeau et le prix réduit', () => {
    expect(read('src/components/profile/StyleShopModal.tsx')).toContain('FirstPurchasePerkBanner');
    expect(read('src/components/Avatars/AvatarShopModal.tsx')).toContain('FirstPurchasePerkBanner');
    expect(read('src/components/shared/FirstPurchasePerkBanner.tsx')).toContain("color: '#78350F'");
  });
  it('Roue : le plus petit lot en jetons est 40 jetons pour un tour à 50', async () => {
    const { WHEEL_PRIZES, WHEEL_DEFAULTS } = await import('../shared/wheelFortune');
    const small = WHEEL_PRIZES.filter((p) => p.type === 'tokens' && p.amount > 0).map((p) => p.amount);
    expect(Math.min(...small)).toBeGreaterThanOrEqual(40);
    expect(WHEEL_DEFAULTS.cost).toBe(50);
  });
});

describe('Alertes de sécurité du Fondateur : e-mail et SMS seulement', () => {
  it('aucune notification d\'application n\'est envoyée pour les alertes d\'intrusion', () => {
    const s = read('server.ts');
    const f = s.slice(s.indexOf('async function sendFounderIntrusionAlerts'), s.indexOf('// ─── Compteur SMS du Fondateur'));
    expect(f).not.toContain('sendFounderPushNotification');
    expect(f).toContain('alert.email');
    expect(f).toContain('alert.sms');
  });
});

describe('Roue : le Fondateur peut rétablir son solde après des tours de test', () => {
  it('le serveur retire les gains, rend les mises, supprime les lots gagnés et exige le code', () => {
    const s = read('server.ts') + read('server/wheel/wheelRoutes.ts');
    const b = s.slice(s.indexOf('app.post("/api/founder/wheel/restore"'), s.indexOf('app.get("/api/founder/wheel/settings"'));
    expect(b).toContain('testTokensGate');
    expect(b).toContain('checkTestCode');
    expect(b).toContain('preview');
    expect(b).toContain('"wheel_win"');
    expect(b).toContain('"wheel_spin"');
    expect(b).toContain('restored: true');
    expect(b).toContain('FOUNDER_WHEEL_RESTORE');
    expect(b).toContain('Math.max(0, capBalance(');
  });
  it('le bouton est dans le mode fondateur de la Roue, avec confirmation', () => {
    const w = read('src/components/profile/WheelModal.tsx');
    expect(w).toContain('wheel-founder-restore');
    expect(w).toContain('wheel-restore-confirm');
    expect(w).toContain('wheel-restore-note');
    expect(w).not.toContain('window.confirm');
    expect(read('src/services/communityService.ts')).toContain("'/api/founder/wheel/restore'");
  });
});

describe('Test de notification : message clair quand le serveur n\'a pas les clés', () => {
  it('le test dit si les clés VAPID manquent ou si les notifications sont coupées', () => {
    const s = read('server/push/pushRoutes.ts');
    expect(s).toContain('VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY');
    expect(s).toContain('DISABLE_BACKGROUND_JOBS=true dans Render');
  });
});

describe('Code de connexion du Fondateur : part même si les tâches automatiques sont coupées', () => {
  it('seul le code de connexion ignore DISABLE_BACKGROUND_JOBS', () => {
    const s = read('server.ts');
    expect(s).toContain('isBackgroundJobsDisabled && !opts?.ignoreJobsFlag');
    expect((s.match(/ignoreJobsFlag: true/g) || []).length).toBe(1);
  });
});

describe('Mode PC : Sentinelles seulement pour ceux qui y ont droit, carte agrandie sans couvrir la page', () => {
  it('le menu latéral PC utilise la même règle d\'accès Sentinelle que le reste (plus de « || true »)', () => {
    const s = read('src/components/Navigation/DesktopSidebar.tsx');
    expect(s).toContain("import { useSentinelAccess }");
    expect(s).toContain("if (item.id === 'sentinel') return sentinelAccess;");
    expect(s).not.toContain("|| true;");
  });
  it('la carte de droite s\'agrandit sur la moitié de l\'écran au plus et ne remplace pas la page', () => {
    const l = read('src/components/Navigation/AndroidPageLayout.tsx');
    expect(l).toContain('w-[50vw] max-w-[50vw]');
    expect(l).toContain("e.key === 'Escape'");
    expect(l).toContain('isExpanded: isMapExpanded');
    const r = read('src/components/Navigation/DesktopRightPanel.tsx');
    expect(r).toContain('desktop-map-toggle');
    expect(r).toContain('const handleMap = onToggleExpand ? onToggleExpand : onOpenMap;');
  });
});

describe('Mode PC : les pages Abonnement, Offres et boutiques s\'ouvrent dans la colonne du milieu', () => {
  const pages = [
    'src/components/OffersPage.tsx', 'src/components/ManageSubscriptionsPage.tsx', 'src/components/SubscriptionPlansModal.tsx',
    'src/components/Family/FamilyPlansModal.tsx', 'src/components/SecurityPackModal.tsx', 'src/components/TripPassModal.tsx',
    'src/components/PaywallModal.tsx', 'src/components/Avatars/AvatarShopModal.tsx', 'src/components/Wallet/CosmeticTokenSatchelModal.tsx',
    'src/components/Copilot/RaphaelSkillShopModal.tsx', 'src/components/SettingsModal.tsx', 'src/components/CustomWatcherNumberModal.tsx',
  ];
  it('ces pages utilisent data-desktop-page (centre) et non plus data-desktop-overlay (tout l\'écran)', () => {
    for (const f of pages) expect(read(f)).toContain('data-desktop-page');
    expect(read('src/components/OffersPage.tsx')).not.toContain('data-desktop-overlay');
  });
  it('la règle CSS garde le menu de gauche et la carte de droite visibles', () => {
    const css = read('src/index.css');
    expect(css).toContain('[data-desktop-page]');
    expect(css).toContain('left: var(--afrisos-sidebar-w, 0px) !important;');
    expect(css).toContain('right: var(--afrisos-right-panel-w, 0px) !important;');
  });
});

describe('Mode PC : la vraie carte de l\'application dans le tiroir de droite', () => {
  it('le tiroir reçoit la vraie MapView (et non plus seulement un dessin)', () => {
    const a = read('src/App.tsx');
    expect(a).toContain('mapSlot={(isModuleCitizenVisible(\'map\') || isSuperFounder)');
    expect(a).toContain("mapInCenter={activeTab === 'map' && secondaryView === 'none'}");
    const r = read('src/components/Navigation/DesktopRightPanel.tsx');
    expect(r).toContain('desktop-real-map');
    expect(r).toContain('desktop-map-in-center');
    expect(r).toContain('{mapSlot}');
  });
  it('ouvrir le tiroir par la poignée agrandit la carte jusqu\'au milieu de l\'écran', () => {
    const l = read('src/components/Navigation/AndroidPageLayout.tsx');
    expect(l).toContain('props?.mapSlot) setIsMapExpanded(true)');
  });
});

describe('Mode PC : un clic dans le menu latéral ferme l\'Abonnement et va directement à la page cliquée', () => {
  it('le menu latéral prévient l\'application dès qu\'on clique dedans', () => {
    expect(read('src/components/Navigation/AndroidPageLayout.tsx')).toContain('onClickCapture={onSidebarInteract}');
    const a = read('src/App.tsx');
    expect(a).toContain('onSidebarInteract={() => {');
    expect(a).toContain('setIsMonetizationOpen(false);\n          setIsSettingsOpen(false);');
  });
});

describe('Mode PC : plus de bouton retour sur les pages, tiroir de la carte sans défilement', () => {
  it('le bouton retour est caché en PC sauf quand il revient à l\'intérieur d\'une page', () => {
    expect(read('src/components/Navigation/AndroidBackButton.tsx')).toContain("keepOnDesktop ? '' : 'desktop:hidden '");
    expect(read('src/components/Navigation/PageHeader.tsx')).toContain('keepOnDesktop={keepBackOnDesktop}');
    expect(read('src/components/Views/CommunityTrustView.tsx')).toContain('keepBackOnDesktop={Boolean(current)}');
    expect(read('src/components/Views/ProfileView.tsx')).toContain('keepBackOnDesktop');
    expect(read('src/components/Views/ServicesView.tsx')).toContain("keepBackOnDesktop={viewState !== 'CATEGORIES'}");
    expect(read('src/components/Partner/PartnerSpaceView.tsx')).toContain('keepBackOnDesktop');
    expect(read('src/components/pro/ProSettings.tsx')).toContain('keepOnDesktop');
  });
  it('avec la vraie carte, le tiroir ne défile pas et rien n\'est affiché sous la carte', () => {
    const r = read('src/components/Navigation/DesktopRightPanel.tsx');
    expect(r).toContain('const realMapMode = Boolean(mapSlot) || mapInCenter;');
    expect(r).toContain("realMapMode ? 'flex-1 min-h-0 flex flex-col overflow-hidden'");
    expect(r).toContain('{!realMapMode && (');
    expect(r).not.toContain('desktop-map-open-page');
  });
});

describe('Mode PC forcé : le téléphone affiche vraiment la page comme sur un écran de 1024 px', () => {
  it('« Activé » change la balise viewport, les autres choix la remettent telle quelle', () => {
    const s = read('src/utils/pcModeOverride.ts');
    expect(s).toContain("const PC_VIEWPORT = 'width=1024, user-scalable=yes");
    expect(s).toContain("getPcModeOverride() === 'on' ? PC_VIEWPORT : original");
    expect(s).toContain('data-afrisos-original');
    expect(s).toContain('initPcModeOverride');
    expect(s).toContain("get('pc')");
  });
  it('choisir un réglage applique tout de suite le viewport', () => {
    const s = read('src/utils/pcModeOverride.ts');
    const i = s.indexOf('export function setPcModeOverride');
    expect(s.slice(i, i + 400)).toContain('applyPcViewport();');
  });
});

describe('Faux tableau de bord : même allure PC que le vrai (menu à gauche, contenu large)', () => {
  it('sur PC, le faux tableau a un menu vertical à gauche et un contenu large', () => {
    const t = read('src/components/founder/FounderTrapView.tsx');
    expect(t).toContain('desktop:max-w-6xl');
    expect(t).toContain('desktop:grid-cols-[230px_minmax(0,1fr)]');
    expect(t).toContain('desktop:flex-col');
    expect(t).toContain('desktop:grid-cols-4');
  });
});

describe('Notifications : ouvrent la bonne page (13 déc)', () => {
  it('le service worker construit une URL avec ?route= même si url est un simple chemin', () => {
    const sw = read('public/push-handlers.js');
    expect(sw).toContain('hasRouteInUrl');
    expect(sw).toContain('hasRouteInUrl ? notifData.url : routeUrl');
  });
  it("le serveur n'envoie plus le chemin /notifications (qui ouvrait la carte)", () => {
    const srv = read('server.ts');
    expect(srv).not.toContain('|| "/notifications")');
    expect(srv).toContain('/?route=notifications');
  });
  it('App gère wallet, founder_security, founder_overview, sos_monitoring et /notifications', () => {
    const app = read('src/App.tsx');
    expect(app).toContain("targetRoute === 'founder_security'");
    expect(app).toContain("route === 'sos_monitoring'");
    expect(app).toContain("route === 'wallet'");
    expect(app).toContain('/^\\/notifications\\/?$/i');
  });
});

describe('Verrouillage total + Code Rouge silencieux (13 déc)', () => {
  it('Code Rouge n\'envoie aucune notification', () => {
    const c = read('src/components/founder/FounderCenter.tsx');
    expect(c).not.toContain('ALERTE ROUGE - DÉCRET DU FONDATEUR');
  });
  it('route verrouillage réservée au Fondateur Suprême, sans notification', () => {
    const srv = read('server.ts') + read('server/routes/healthAndLockdownRoutes.ts');
    const i = srv.indexOf('app.post("/api/founder/lockdown"');
    const block = srv.slice(i, i + 2500);
    expect(block).toContain('verifySupremeFounder');
    expect(block).not.toMatch(/sendFounderPushNotification|sendEmail|sendSms/i);
    expect(srv).toContain('code: "LOCKDOWN"');
  });
  it('le bouton est dans l\'en-tête fondateur', () => {
    expect(read('src/components/founder/FounderHeader.tsx')).toContain('<FounderLockdownButton />');
  });
});

describe('Adresse fondateur séparée (13 déc)', () => {
  const srv = read('server.ts') + read('server/routes/seoAndHostRoutes.ts');
  it('interrupteur FOUNDER_HOST : éteint par défaut', () => {
    expect(srv).toContain('process.env.FOUNDER_HOST');
    expect(srv).toContain('if (FOUNDER_HOSTS.size === 0) return next();');
  });
  it('les autres adresses refusent la page et les commandes Fondateur (404)', () => {
    expect(srv).toContain('p.startsWith("/api/founder/")');
    expect(srv).toContain('p.startsWith("/api/admin/")');
    expect(srv).toContain('res.status(404)');
  });
  it('ne bloque pas la porte /api/founder-gate', () => {
    const i = srv.indexOf('const FOUNDER_HOSTS');
    const block = srv.slice(i, i + 1800);
    expect(block).not.toContain('startsWith("/api/founder-gate');
    expect(block).not.toContain("startsWith('/founder");
  });
  it("l'adresse fondateur redirige / vers la page fondateur", () => {
    expect(srv).toContain('res.redirect(302, FOUNDER_PAGE_PATH)');
  });
});

describe('FOUNDER_HOST tolérant + diagnostic (13 déc)', () => {
  it('nettoie https://, chemin et espaces', () => {
    const srv = read('server.ts') + read('server/routes/seoAndHostRoutes.ts');
    expect(srv).toContain('replace(/^https?:\\/\\//, "")');
    expect(srv).toContain('app.get("/api/host-mode"');
  });
});

describe('Adresse fondateur : toujours la page fondateur (13 déc)', () => {
  it('main.tsx lance la redirection et elle ne bloque jamais', () => {
    expect(read('src/main.tsx')).toContain('initFounderHostRedirect();');
    const u = read('src/utils/founderHostRedirect.ts');
    expect(u).toContain('/api/host-mode');
    expect(u).toContain('window.location.replace(FOUNDER_PATH)');
    expect(u).toContain("startsWith('/auth/action')");
  });
});

describe('Adresse fondateur : mode fondateur automatique (13 déc)', () => {
  it("App active le mode seulement sur l'adresse fondateur, l'identité reste exigée", () => {
    const app = read('src/App.tsx');
    expect(app).toContain('useFounderModeActive() || isFounderHostKnown()');
    expect(app).toMatch(/founderModeActive &&\s+!isGuest/);
    expect(read('src/utils/founderHostRedirect.ts')).toContain('export function isFounderHostKnown');
  });
  it('les fichiers protégés ne sont pas modifiés', () => {
    expect(read('src/utils/founderMode.ts')).not.toContain('isFounderHostKnown');
    expect(read('src/hooks/useFounderMode.ts')).not.toContain('isFounderHostKnown');
  });
});

describe('PWA fondateur : nom et icône FoundPort (13 déc)', () => {
  it('manifeste fondateur', () => {
    const m = JSON.parse(read('public/founder-manifest.json'));
    expect(m.name).toBe('AfriSOS FoundPort');
    expect(m.short_name).toBe('FoundPort');
    expect(JSON.stringify(m.icons)).toContain('founder-portal-512.png');
    expect(read('public/founder-sw.js')).toContain('founder-portal-512.png');
  });
});

describe('Adresse fondateur : jamais l\'application des utilisateurs (13 déc)', () => {
  it('écran de connexion dédié et pas d\'éjection', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('isFounderHostKnown() && !isSuperFounder');
    expect(app).toContain('<FounderHostLock');
    expect(app).toContain("if (isFounderHostKnown()) return; // adresse Fondateur");
    expect(read('src/components/founder/FounderHostLock.tsx')).toContain('AfriSOS FoundPort');
  });
});

describe('Adresse fondateur : manifeste FoundPort servi par le serveur (13 déc)', () => {
  it('/manifest.json renvoie founder-manifest.json sur l\'adresse fondateur', () => {
    const srv = read('server.ts') + read('server/routes/seoAndHostRoutes.ts');
    expect(srv).toContain('p === "/manifest.json"');
    expect(srv).toContain('"founder-manifest.json"');
  });
});

describe('Adresse fondateur : Google, puis énigmes, puis tableau (13 déc)', () => {
  it('pas de code local redemandé sur l\'adresse fondateur', () => {
    expect(read('src/App.tsx')).toContain('skipLocalPasscode={isFounderHostKnown() && isSuperFounder}');
    const f = read('src/components/founder/FounderStandalonePage.tsx');
    expect(f).toContain('skipLocalPasscode = false');
    expect(f).toContain("if (skipLocalPasscode) {");
  });
});

describe('Adresse fondateur : jamais de retour vers l\'application des utilisateurs (13 déc)', () => {
  it('garde-fous', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('if (!isFounderHostKnown() || isFounderRoute) return;');
    expect(app).toContain('isFounderHostKnown() && isSuperFounder && !isFounderRoute');
    expect(app).toContain('isFounderRoute && (!isDesktop || isFounderHostKnown())');
  });
});

describe('Énigmes sans bouton retour, en-tête « Verrou » (13 déc)', () => {
  it('page des énigmes : Retour seulement hors adresse fondateur (site de test), jamais sur l\'adresse secrète', () => {
    const g = read('src/components/founder/FounderRiddleGate.tsx');
    expect(g).toContain('onBack && !isFounderHostKnown()');
  });
  it('en-tête : cadenas rouge seul, sans le mot Verrou (13 déc, suite)', () => {
    const b = read('src/components/founder/FounderLockdownButton.tsx');
    expect(b).not.toContain('<span>Verrou</span>');
    expect(b).not.toContain('VERROUILLAGE</span>');
    expect(b).toContain("aria-label={active ? 'Verrou activé' : 'Verrou'}");
  });
});

describe('Clé Sécurité & Code d\'Accès déplacée dans Paramètres (13 déc)', () => {
  it('plus de bouton clé autonome dans l\'en-tête, le panneau Paramètres l\'ouvre à la place', () => {
    const h = read('src/components/founder/FounderHeader.tsx');
    expect(h).not.toContain('data-testid="founder-security-btn"');
    expect(h).toContain('onOpenSecurity={onOpenSecurity ?');
    const panel = read('src/components/founder/FounderSettingsPanel.tsx');
    expect(panel).toContain('onOpenSecurity');
  });
});

describe('Entrée du Trône retirée de l\'appli utilisateurs en Production seulement (13 déc)', () => {
  it('le Mode Fondateur reste, seule l\'entrée du tableau disparaît', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('useFounderModeActive() || isFounderHostKnown()');
    expect(app).toContain('const canEnterThrone = isSuperFounder && !isFounderSeparatedOffHost();');
    expect(app).toContain('canEnterThrone ? openFounderDashboard : undefined');
    expect(app).not.toContain('isSuperFounder ? openFounderDashboard');
    expect(app).toContain('const founderViewActive = Boolean(canEnterThrone');
  });
  it('fichiers protégés intacts', () => {
    expect(read('src/utils/founderMode.ts')).not.toContain('isFounderSeparatedOffHost');
    expect(read('src/hooks/useFounderMode.ts')).not.toContain('isFounderSeparatedOffHost');
    expect(read('src/components/founder/FounderModeSwitch.tsx')).not.toContain('isFounderSeparatedOffHost');
  });
});

describe('Tableau fondateur : bouton Quitter (déconnexion) (13 déc)', () => {
  it('la déconnexion est branchée jusqu\'au panneau Paramètres (plus de bouton autonome dans l\'en-tête)', () => {
    const h = read('src/components/founder/FounderHeader.tsx');
    expect(h).toMatch(/toggleFounderTheme,\s+onSignOut,/);
    expect(h).not.toContain('data-testid="founder-signout-btn"');
    expect(read('src/components/founder/FounderCenter.tsx')).toContain('signOutUser(onBack)');
  });
});

describe('Adresse fondateur : Google, code masqué, énigmes (13 déc)', () => {
  it('le code est demandé avant les énigmes, masqué', () => {
    const app = read('src/App.tsx');
    expect(app.indexOf('<FounderHostPasscodeGate')).toBeGreaterThan(0);
    expect(app.indexOf('<FounderHostPasscodeGate')).toBeLessThan(app.indexOf('<FounderRiddleGate'));
    const g = read('src/components/founder/FounderHostPasscodeGate.tsx');
    expect(g.match(/type="password"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(g).toContain('verifyFounderPasscode');
  });
});

describe('Espace Pro : page non coupée (13 déc)', () => {
  it('plus de marge ni de fond en plus autour de la page (comme la Boutique)', () => {
    const v = read('src/components/Views/ProDashboardView.tsx');
    expect(v).toContain('className="w-full max-w-xl mx-auto pb-36 space-y-4 text-[#171513] dark:text-white animate-in fade-in duration-200"');
    expect(v).not.toContain('px-3 sm:px-4 bg-white dark:bg-[#0A0D14] text-[#171513]');
  });
});

describe('Adresse fondateur : nom/icône dans la page d\'accueil, pas d\'éclair de l\'ancienne page (13 déc)', () => {
  it('le serveur réécrit titre et icônes pour FoundPort', () => {
    const srv = read('server.ts');
    expect(srv).toContain('<title>AfriSOS FoundPort</title>');
    expect(srv).toContain('/icons/founder-portal-192.png');
    expect(srv).toContain("FOUNDER_HOSTS.has(String(_req.hostname || '').toLowerCase())");
  });
  it("la page « étape 1/3 » n'est plus affichée avant la connexion sur l'adresse fondateur", () => {
    expect(read('src/App.tsx')).toContain('!(isFounderHostKnown() && !isSuperFounder)');
  });
});

describe('PWA fondateur : manifeste jamais périmé (13 déc)', () => {
  it('founder-manifest.json : jamais en cache, réseau d\'abord', () => {
    expect(read('server.ts')).toContain("filePath.endsWith('founder-manifest.json')");
    expect(read('public/sw.js')).toContain("url.pathname.endsWith('manifest.json') ||");
  });
});

describe('Déconnexion fondateur : la confirmation existe sur les pages Fondateur (13 déc)', () => {
  it('la fenêtre de confirmation est rendue avec la page Fondateur, le code et l\'écran Google', () => {
    const app = read('src/App.tsx');
    expect((app.match(/<SignOutConfirmationModal \/>/g) || []).length).toBeGreaterThanOrEqual(4);
  });
  it('plus de bouton de déconnexion autonome dans l\'en-tête : seul le panneau Paramètres en propose un', () => {
    const h = read('src/components/founder/FounderHeader.tsx');
    expect(h).not.toContain('data-testid="founder-signout-btn"');
    expect(h).not.toContain('<span>Quitter</span>');
    const panel = read('src/components/founder/FounderSettingsPanel.tsx');
    expect(panel).toContain('data-testid="founder-settings-signout-btn"');
  });
});

describe('Porte fondateur : les 4 modes de connexion visibles pour le Fondateur (13 déc)', () => {
  it('Google, e-mail, téléphone et Apple (bientôt)', () => {
    const l = read('src/components/founder/FounderHostLock.tsx');
    expect(l).toContain('Continuer avec Google');
    expect(l).toContain('Continuer avec e-mail');
    expect(l).toContain('Continuer avec un numéro de téléphone');
    expect(l).toContain('Apple (Bientôt disponible)');
    expect(l).toContain('signInWithEmail');
    expect(l).toContain('sendPhoneOtp');
    expect(l).toContain('confirmPhoneOtp');
  });
});

describe('Porte fondateur : le code personnel est redemandé après chaque connexion (13 déc)', () => {
  it("l'écran de connexion efface la validation du code", () => {
    expect(read('src/components/founder/FounderHostLock.tsx')).toContain('setSession2FAAuthenticated(false)');
  });
});

describe('Fondateur : lier e-mail + mot de passe et téléphone au compte (13 déc)', () => {
  it('composant branché dans les Paramètres Fondateur, sans stocker de secret', () => {
    expect(read('src/components/founder/FounderSettingsPanel.tsx')).toContain('<FounderLinkLogin />');
    const l = read('src/components/founder/FounderLinkLogin.tsx');
    expect(l).toContain('linkWithCredential');
    expect(l).toContain('linkWithPhoneNumber');
    expect(l).not.toMatch(/localStorage|sessionStorage|console\.log/);
  });
});

describe('Animation fondateur 2 scènes + adresse Google propre', () => {
  it('animation ~5 s en 2 scènes', () => {
    const a = read('src/components/founder/FounderEntryAnimation.tsx');
    expect(a).toContain('setScene(2)');
    expect(a).toContain('}, 5000)');
    expect(a).toContain('prefers-reduced-motion');
  });
  it('authDomain suit le domaine fondateur', () => {
    const f = read('src/config/firebase.ts');
    expect(f).toContain('window.location.hostname');
    expect(f).toContain('afrisos\\.online');
  });
});

describe('Fondateur : Paramètres en sections, barre plus basse, engrenage déplaçable', () => {
  it('Paramètres rangés en 4 sections', () => {
    const p = read('src/components/founder/FounderSettingsPanel.tsx');
    for (const id of ['apparence', 'compte', 'systeme', 'securite']) expect(p).toContain(`id="${id}"`);
    expect(p).toContain('data-testid="founder-settings-signout-btn"');
    expect(p).toContain('data-testid="founder-settings-theme-btn"');
  });
  it('barre de navigation du bas plus basse', () => {
    expect(read('src/components/founder/FounderModules.tsx')).toContain('md:hidden fixed bottom-0 left-0 right-0');
  });
  it('engrenage flottant déplaçable, position retenue', () => {
    const g = read('src/components/founder/FounderModuleGear.tsx');
    expect(g).toContain('onPointerMove');
    expect(g).toContain('afrisos_founder_gear_pos');
    expect(g).toContain("touchAction: 'none'");
  });
});

describe('FoundPort : réglages isolés de l\'appli normale', () => {
  it('aucune synchro des préférences avec le compte sur l\'adresse fondateur', () => {
    const s = read('src/utils/storage.ts');
    expect(s).toContain('isFounderPortalIsolated');
    expect((s.match(/isFounderPortalIsolated\(\)/g) || []).length).toBeGreaterThanOrEqual(4);
  });
});

describe('Page des énigmes : animations 3D / motion design', () => {
  it('décor animé, cadenas en orbite, respect de la réduction des animations', () => {
    const r = read('src/components/founder/FounderRiddleGate.tsx');
    expect(r).toContain('rg-orbit-a');
    expect(r).toContain('rg-hex');
    expect(r).toContain('rg-hud-a');
    expect(r).not.toContain('rg-scan');
    expect(r).toContain('prefers-reduced-motion');
    expect(r).toContain('pointer-events-none');
  });
});

describe('Tableau fondateur : modules classés par familles', () => {
  it('liste « Tous » groupée par pôle, aucun module perdu (groupe Autres)', () => {
    const m = read('src/components/founder/FounderModules.tsx');
    expect(m).toContain('drawerGroups');
    expect(m).toContain('data-testid="founder-modules-grouped"');
    expect(m).toContain("key: 'autres'");
    expect(m).toContain('setActiveTab(item.id)');
  });
});

describe('Modules fondateur : le texte ne déborde plus des rectangles', () => {
  it('cartes avec overflow-hidden, description sur 2 lignes max et coupée proprement', () => {
    const m = read('src/components/founder/FounderModules.tsx');
    expect(m).toContain('min-h-[64px] overflow-hidden min-w-0');
    expect(m).toContain('line-clamp-2 break-words min-w-0');
  });
});

describe('Énigmes : décor figé (clavier) ; tableau : mouvements légers', () => {
  it('le décor garde sa taille quand le clavier s\'ouvre', () => {
    const r = read('src/components/founder/FounderRiddleGate.tsx');
    expect(r).toContain('decorSize');
    expect(r).toContain('Math.abs(window.innerWidth - prev.w) < 40');
  });
  it('tableau fondateur : plus de filet blanc qui passe en haut', () => {
    const c = read('src/components/founder/FounderCenter.tsx');
    expect(c).not.toContain('fc-shimmer');
  });
  it('Vue : accès rangés par familles, pliés par défaut', () => {
    expect(read('src/components/founder/FounderOverview.tsx')).toContain('<FounderFamilyShortcuts');
    const f = read('src/components/founder/FounderFamilyShortcuts.tsx');
    expect(f).toContain('useState<string | null>(null)');
    expect(f).toContain('onNavigateTab(m.id as FounderTab)');
  });
});

describe('Paramètres fondateur : sections pliées, une seule ouverte ; aperçu des polices', () => {
  it('pliées par défaut, une à la fois', () => {
    const p = read('src/components/founder/FounderSettingsPanel.tsx');
    expect(p).toContain('useState<string | null>(null)');
    expect(p).toContain('cur === id ? null : id');
    expect(p).not.toContain('defaultOpen');
  });
  it('chaque police s\'affiche dans sa propre police', () => {
    const p = read('src/components/founder/FounderSettingsPanel.tsx');
    expect(p).toContain('font-preview-${f.id}');
    expect(p).toContain('Great Vibes (Calligraphie Royale)');
    expect(p).toContain('getDisabledFonts');
    expect(p).toContain('founder-settings-textsize');
  });
});

describe('Paramètres fondateur : changer le code et page d\'ouverture', () => {
  it('changement de code, page d\'ouverture', () => {
    const e = read('src/components/founder/FounderSettingsExtras.tsx');
    expect(e).toContain('changeFounderPasscode');
    expect(e).toContain('afrisos_founder_start_tab');
    const p = read('src/components/founder/FounderSettingsPanel.tsx');
    expect(p).toContain('id="raccourcis"');
    expect(p).toContain('<FounderPasscodeChange />');
    expect(read('src/components/founder/FounderCenter.tsx')).toContain('afrisos_founder_start_tab');
  });
});

describe('Vue fondateur : blocs réordonnés, rien supprimé', () => {
  it('ordre : en-tête, vigilance, état vital, accès par familles, synchro', () => {
    const o = read('src/components/founder/FounderOverview.tsx');
    const pos = ['1. EN-TÊTE DU COCKPIT', '4. VIGILANCE', '2. ÉTAT VITAL', '<FounderFamilyShortcuts', '5. SYNCHRONISATION'].map((k) => o.indexOf(k));
    expect(pos.every((x) => x > 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(o).toContain('id="founder-sync-and-crisis"');
  });
});

describe('Fondateur : le panneau des notifications reste toujours au-dessus', () => {
  it('l\'en-tête passe au-dessus de tout quand le panneau est ouvert', () => {
    const h = read('src/components/founder/FounderHeader.tsx');
    expect(h).toContain("isPanelOpen ? 'z-[9000]' : 'z-30'");
    expect(h).toContain('z-[9001]');
  });
});

describe('Assistance & Réseaux : noms seulement, liens https, textes 12 px, taille du texte retenue', () => {
  it('le panneau n\'affiche que les noms et filtre les liens https', () => {
    const p = read('src/components/founder/FounderSettingsPanel.tsx');
    for (const l of ['Contact WhatsApp', 'Groupe WhatsApp', 'Chaîne WhatsApp', 'Facebook', 'Instagram', 'TikTok']) expect(p).toContain(`label: '${l}'`);
    expect(p).toContain('safeHttps');
    expect(p).not.toMatch(/text-\[1[01]px\]/);
  });
  it('Instagram et chaîne WhatsApp configurables et validés en https', () => {
    const s = read('src/services/contactConfigService.ts');
    expect(s).toContain('instagramUrl');
    expect(s).toContain('whatsappChannelUrl');
    expect(read('src/components/founder/ContactConfigCard.tsx')).toContain('whatsappChannelUrl');
  });
  it('taille du texte : l\'état de l\'appli reste aligné', () => {
    expect(read('src/utils/storage.ts')).toContain('afrisos_text_size_updated');
    expect(read('src/App.tsx')).toContain("addEventListener('afrisos_text_size_updated'");
  });
});

describe('Paramètres de l\'appli : réseaux par noms, avec Instagram et chaîne WhatsApp', () => {
  it('plus de lien brut affiché, noms seulement', () => {
    const s = read('src/components/Views/SettingsView.tsx');
    expect(s).toContain('contactSettings.instagramUrl');
    expect(s).toContain('contactSettings.whatsappChannelUrl');
    expect(s).toContain('>Chaîne WhatsApp</p>');
    expect(s).not.toMatch(/\{contactSettings\.(facebookUrl|tiktokUrl|whatsappGroupUrl)\}<\/p>/);
  });
});

describe('Réseaux : pastilles reconnaissables sans lire', () => {
  it('une pastille propre à chaque réseau, utilisée dans les deux Paramètres', () => {
    const b = read('src/components/common/NetworkBadge.tsx');
    for (const k of ['wa-contact', 'wa-group', 'wa-channel', 'facebook', 'instagram', 'tiktok']) expect(b).toContain(k);
    expect(read('src/components/founder/FounderSettingsPanel.tsx')).toContain('<NetworkBadge');
    expect(read('src/components/Views/SettingsView.tsx')).toContain('<NetworkBadge');
  });
});

describe('Logos des réseaux choisis par le fondateur', () => {
  it('sélecteur d\'image par champ, image réduite et vérifiée', () => {
    const c = read('src/components/founder/ContactConfigCard.tsx');
    for (const k of ['wa-contact', 'wa-group', 'wa-channel', 'facebook', 'instagram', 'tiktok']) expect(c).toContain(`kind="${k}"`);
    expect(c).toContain("next[kind] = v || ''");
    expect(read('src/components/founder/NetworkIconPicker.tsx')).toContain('toDataURL');
    const s = read('src/services/contactConfigService.ts');
    expect(s).toContain('safeNetworkIcon');
    expect(s).toContain('networkIcons');
    expect(read('src/components/common/NetworkBadge.tsx')).toContain('safeNetworkIcon(iconUrl)');
    expect(read('src/components/Views/SettingsView.tsx')).toContain('iconUrl={contactSettings.networkIcons');
  });
});

describe('Sécurité fondateur : coupure réelle des appareils, préférences privées, console propre', () => {
  it('révocation = sessions invalidées côté serveur + reconnexion annoncée', () => {
    const s = read('server.ts') + read('server/founder/founderDevices.ts');
    expect(s).toContain('reloginRequired: true');
    expect((s.match(/revokeRefreshTokens\(f\.uid\)/g) || []).length).toBeGreaterThanOrEqual(2);
    const p = read('src/components/founder/FounderSettingsPanel.tsx');
    expect((p.match(/window\.confirm/g) || []).length).toBeGreaterThanOrEqual(2);
    expect(p).toContain('auth?.signOut()');
  });
  it('préférences de notifications dans un espace privé (repli sur l\'ancien, puis suppression)', () => {
    const s = read('server.ts') + read('server/founder/founderDevices.ts') + read('server/wallet/commerceRoutes.ts');
    expect(s).toContain('collection("founderPrivate").doc("notifPrefs")');
    expect(s).toContain('readFounderNotifPrefs');
    expect(s).toContain('collection("publicConfig").doc("founderNotifPrefs").delete()');
    expect(read('firestore.rules')).not.toContain('founderPrivate');
  });
  it('plus de messages de diagnostic de connexion dans la console', () => {
    expect(read('src/services/AuthService.ts')).not.toContain('[DIAGNOSTIC]');
  });
});

describe('Carte : raccourci rond « Trajet »', () => {
  it('rond doré qui se déplie, sans dupliquer la logique du trajet', () => {
    const c = read('src/components/Views/MapTripShortcut.tsx');
    for (const id of ['map-shortcut-close', 'map-shortcut-open-trip', 'map-shortcut-cancel-trip', 'map-shortcut-search']) expect(c).toContain(id);
    expect(c).toContain('Où vas-tu ?');
    expect(c).toContain('Annuler ce trajet ?');
    const m = read('src/components/Views/MapView.tsx');
    expect(m).toContain('<MapTripShortcut');
    expect(m).toContain('map-toolbox-trip');
    expect(m).toContain("finishActiveTrip('CANCELLED')");
    expect(read('src/App.tsx').split("onOpenMyTrip={() => changeView('trip-protection')}").length - 1).toBeGreaterThanOrEqual(2);
  });
});

describe('Radar d\'alertes : bouton Retour', () => {
  it('la page radar a un bouton Retour', () => {
    expect(read('src/App.tsx')).toContain('title="Radar d\'alertes"');
  });
});

describe('Ouvrir Contexte : alerte précise', () => {
  it('retrouve l\'alerte par plusieurs identifiants', () => {
    expect(read('src/components/Views/AlertsView.tsx')).toContain('incidentId === focusedAlertId');
    expect(read('src/components/Views/InboxView.tsx')).toContain('alertId: notif.alertId || targetPubOrIncidentId');
  });
});

describe('Carte : barre pliable et recherche de lieux', () => {
  it('barre pliable vers le haut + recherche + préremplissage du trajet', () => {
    const m = read('src/components/Views/MapView.tsx');
    for (const id of ['map-header-collapse', 'map-header-expand', 'map-place-search-toggle', 'map-place-go', 'map-place-from']) expect(m).toContain(id);
    expect(m).toContain('afrisos_trip_prefill');
    expect(read('src/components/Views/TripProtectionView.tsx')).toContain('afrisos_trip_prefill');
  });
});

describe('Carte : repère du lieu cherché', () => {
  it('un repère est posé sur le lieu choisi', () => {
    expect(read('src/components/Views/MapView.tsx')).toContain('placeMarkerRef');
  });
});

describe('Baromètre Calme/Tendu : alertes proches, sans faux score', () => {
  it('compte les signalements dans un rayon et n\'affiche plus de score', () => {
    const w = read('src/components/NeighborhoodVibeWidget.tsx');
    expect(w).toContain('radiusKm');
    expect(w).toContain('distanceKm');
    expect(w).not.toContain('/100');
    expect(w).not.toContain('score: 98');
    expect(read('src/components/Views/MapView.tsx')).toContain('radiusKm={5}');
  });
});

describe('Ouvrir Contexte : cible logique, sans mot Sentinelle superflu', () => {
  it('reçus/achats -> Portefeuille, sinon bouton caché (plus de repli sur la carte)', () => {
    const i = read('src/components/Views/InboxView.tsx');
    expect(i).toContain('resolveContext');
    expect(i).toContain("target: 'wallet'");
    expect(i).toContain('notif-open-context');
    expect(i).not.toContain("onNavigate('map')");
    expect(read('src/App.tsx')).toContain("target === 'wallet'");
  });
  it('le mot Sentinelle a disparu des textes visibles hors module', () => {
    expect(read('src/components/NeighborhoodVibeWidget.tsx')).not.toContain('Sentinelle');
    expect(read('src/components/Views/AlertsView.tsx')).not.toMatch(/Sentinelle|Sentinel /);
  });
});

describe('Sons de notification : module verrouillé, vide, visible du Fondateur', () => {
  it('module verrouillé et masqué par défaut pour les citoyens', () => {
    const d = read('src/config/defaultModules.ts');
    const i = d.indexOf("id: 'settings_notification_sounds'");
    expect(i).toBeGreaterThan(0);
    const block = d.slice(i, i + 900);
    expect(block).toContain("status: 'COMING_SOON'");
    expect(block).toContain('isCitizenVisible: false');
  });
  it('aucun son fourni, emplacements vides, taille limitée', () => {
    const s = read('src/services/notificationSoundService.ts');
    expect(s).toContain('MAX_SOUND_FILE_BYTES');
    expect(s).not.toMatch(/data:audio\/[a-z-]+;base64,[A-Za-z0-9+/]{20}/);
  });
  it('fiche Fondateur et bloc Paramètres branchés au module', () => {
    expect(read('src/components/founder/SystemCenter.tsx')).toContain('<NotificationSoundsCard');
    expect(read('src/components/Views/SettingsView.tsx')).toContain("isModuleOperationalForCitizen('settings_notification_sounds')");
    expect(read('src/App.tsx')).toContain('setNotificationSoundsEnabled');
    expect(read('src/services/NotificationService.ts')).toContain('playCustomNotificationSound');
  });
});

describe('CSP : corrections avant activation', () => {
  it('empreintes exactes des scripts, cadre de connexion Google sur notre domaine, sources de service worker', () => {
    const sv = read('server.ts') + read('server/middleware/security.ts');
    expect(sv).not.toContain('match[1].trim();');
    expect(sv).toContain("frameSrc: [\"'self'\"");
    for (const h of ['https://unpkg.com', 'https://fonts.gstatic.com', 'https://lh3.googleusercontent.com', 'https://images.unsplash.com', 'https://apis.google.com']) expect(sv).toContain(h);
  });
});

describe('Audit sécurité : petits correctifs', () => {
  it('le clic sur une notification n\'ouvre que notre domaine, plus de message DEBUG sur l\'envoi de fichiers', () => {
    expect(read('public/push-handlers.js')).toContain('urlIsOurs');
    expect(read('server.ts')).not.toContain('[DEBUG] /api/storage/presigned-url called');
  });
});

describe('Vibrations distinctes et parrainage renforcé', () => {
  it('motifs de vibration distincts (application ouverte et fermée)', () => {
    expect(read('public/push-handlers.js')).toContain('vibrationPatternFor');
    expect(read('src/services/NotificationService.ts')).toContain('[500, 200, 500, 200, 500]');
  });
  it('parrainage : e-mails jetables refusés et plafond par connexion', () => {
    const sv = read('server.ts') + read('server/community/referral.ts');
    expect(sv).toContain('REFERRAL_DISPOSABLE_DOMAINS');
    expect(sv).toContain('REFERRAL_MAX_PER_IP_PER_DAY');
    expect(sv).toContain('ipHash');
  });
});

describe('Audit 2 : codes sûrs, invité sans alerte réelle, voisinage limité', () => {
  it('codes générés avec crypto, invité = simulation, voisinage limité et atomique', () => {
    const sv = read('server.ts') + read('server/wallet/walletRoutes.ts');
    expect(sv).toContain('secureRandomCode(10)');
    expect(sv).not.toContain('Math.floor(100000 + Math.random() * 900000)');
    expect(sv).toContain("verifiedUserId === 'guest' ||");
    const nb = read('server/community/neighborhood.ts');
    expect(nb).toContain('FieldValue.arrayUnion(authUser.uid)');
    expect(nb).toContain('__nbJoinHits');
  });
});

describe('Photo de profil : même photo en-tête et Paramètres', () => {
  it('les Paramètres utilisent le même composant et la même source que l\'en-tête', () => {
    const st = read('src/components/Views/SettingsView.tsx');
    expect(st).toContain('<UserAvatar');
    expect(st).toContain('(authUser || currentUser)?.avatar');
  });
});

describe('Raphaël indisponible : message au milieu de l\'écran', () => {
  it('le message est centré et temporaire', () => {
    const m = read('src/components/Views/MapView.tsx');
    expect(m).toContain('map-center-notice');
    expect(m).toContain('setCenterNotice(access.reason');
  });
});

describe('Triche GPS sur les votes : précision obligatoire', () => {
  it('sans précision GPS, pas de « sur place »', () => {
    expect(read('server/gamification/gamificationRoutes.ts')).toContain('Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 300');
  });
});

describe('Icône FoundPort : logo rond fondu avec la page', () => {
  it('manifeste et écrans fondateur utilisent l\'icône sans carré, fond #0A0804', () => {
    const m = read('public/founder-manifest.json');
    expect(m).toContain('founder-portal-v2-512.png');
    expect(m).toContain('"background_color": "#0A0804"');
    expect(read('src/components/founder/FounderHostLock.tsx')).toContain("background: '#0A0804'");
    expect(read('public/founder-sw.js')).toContain('founder-portal-v2-512.png');
  });
});

describe('Carte : barre pliée, les autres éléments remontent', () => {
  it('positions dépendantes de la barre du haut', () => {
    const m = read('src/components/Views/MapView.tsx');
    expect(m).toContain("const T16 = headerCollapsed ? 'top-1.5' : 'top-16'");
    expect(m).toContain('absolute ${T16} right-3');
    expect(m).toContain("headerCollapsed ? 'left-16 h-[44px] flex items-center max-w-[calc(100%-172px)]' : 'left-3'");
  });
});

describe('Chargement plus rapide (économie de données)', () => {
  it('précharge les écrans en arrière-plan et respecte l’économie de données', () => {
    expect(read('src/App.tsx')).toContain('startIdlePrefetch([');
    const saver = read('src/utils/dataSaver.ts');
    expect(saver).toContain('saveData');
    expect(saver).toContain("effectiveType === '2g'");
  });
  it('préchauffe au plus 5 débuts de vidéo sans balise vidéo cachée', () => {
    const w = read('src/components/shared/VideoWarmup.tsx');
    expect(w).toContain('MAX_PER_SESSION = 5');
    expect(w).not.toContain('<video');
    expect(read('src/components/shared/FeedCard.tsx')).toContain('<VideoWarmup');
    expect(read('src/components/Views/SettingsView.tsx')).toContain('<DataSaverToggle />');
  });
});

describe('Réglages : modules longs en fenêtre au milieu', () => {
  it('Actions rapides et Position de la barre s’ouvrent dans une fenêtre', () => {
    const s = read('src/components/Views/SettingsView.tsx');
    expect(s).toContain('testId="settings-quick-actions-section"');
    expect(s).toContain('testId="settings-nav-position-section"');
    expect(s.match(/<SettingsPopupModule/g)?.length).toBe(2);
    const m = read('src/components/settings/SettingsPopupModule.tsx');
    expect(m).toContain('role="dialog"');
    expect(m).toContain('min-h-[44px]');
  });
});

describe('Économie de données : aperçus vidéo', () => {
  it('ne télécharge pas les vidéos sans affiche quand le réglage est actif', () => {
    const f = read('src/components/shared/FeedCard.tsx');
    expect(f).toContain('visible && PREVIEW_POSTERLESS_VIDEOS && !dataSaver');
    expect(read('src/hooks/useDataSaver.ts')).toContain('afrisos-data-saver-changed');
  });
});

describe('Mode discret (SOS silencieux)', () => {
  it('écran noir, 3 appuis ou appui long, raccourci Notes', () => {
    const s = read('src/components/DiscreetSosScreen.tsx');
    expect(s).toContain('LONG_PRESS_MS = 3000');
    expect(s).toContain('taps.current.length >= 3');
    expect(read('public/manifest.json')).toContain('/?discreet=1');
    expect(read('src/App.tsx')).toContain("get('discreet') === '1'");
  });
  it('envoi silencieux : jamais pour un invité, aucune vibration ni son', () => {
    const svc = read('src/services/DiscreetSosService.ts');
    expect(svc).toContain('/api/sos/notify-contacts');
    expect(svc).toContain("return 'blocked'");
    expect(svc).not.toContain('vibrate');
    expect(svc).not.toContain('Audio(');
    expect(read('src/components/ShakeSosWatcher.tsx')).toContain('NEEDED = 4');
    expect(read('src/components/Views/SettingsView.tsx')).toContain('<DiscreetModeSettings />');
  });
});

describe('Mode discret : icône sur l’écran d’accueil', () => {
  it('la page s’appelle Notes, icône neutre, adresse à copier', () => {
    const s = read('src/components/DiscreetSosScreen.tsx');
    expect(s).toContain("document.title = 'Notes'");
    expect(s).toContain('/icons/discreet-notes-192.png');
    expect(s).toContain('discreet-address');
  });
});

describe('Mode discret : gestes fiables sur Android', () => {
  it('compte les appuis au contact et ne s’arrête pas sur l’annulation Android', () => {
    const s = read('src/components/DiscreetSosScreen.tsx');
    expect(s).toContain('onPointerDown: press, onTouchStart: press');
    expect(s).toContain("window.addEventListener('touchend', up, true)");
    expect(s).not.toContain('onPointerCancel');
  });
});

describe('Secousse SOS : 4 secousses en 2 secondes avec compteur de test', () => {
  it('seuil abaissé, fenêtre 2 s, retour visible dans les réglages seulement', () => {
    const w = read('src/components/ShakeSosWatcher.tsx');
    expect(w).toContain('NEEDED = 4');
    expect(w).toContain('WINDOW_MS = 2000');
    expect(w).toContain('afrisos-shake-spike');
    expect(read('src/components/settings/DiscreetModeSettings.tsx')).toContain('shake-test-panel');
  });
});

describe('Mode discret : page d’essai défilable avec retour à chaque appui', () => {
  it('défile et affiche appuis / durée d’appui en direct', () => {
    const s = read('src/components/DiscreetSosScreen.tsx');
    expect(s).toContain('fixed inset-0 overflow-y-auto');
    expect(s).toContain('Appuis rapides');
    expect(s).toContain('Appui long');
  });
});

describe('Corbeille des notifications : durée réglable + tout supprimer', () => {
  it('propose 7/15/30 jours et un bouton Tout supprimer maintenant avec confirmation', () => {
    const r = read('src/repositories/NotificationRepository.ts');
    expect(r).toContain('getTrashRetentionDays');
    const v = read('src/components/Views/InboxView.tsx');
    expect(v).toContain('trash-empty-now');
    expect(v).toContain('trash-confirm-yes');
    expect(v).toContain('purgeOldTrash(NotificationRepository.getTrashRetentionDays())');
  });
  it('la secousse fonctionne aussi sur la page noire du mode discret', () => {
    const a = read('src/App.tsx');
    expect(a.match(/<ShakeSosWatcher \/>/g)?.length).toBe(2);
  });
});

describe('Mode discret : installation sous le nom Notes (icône et nom automatiques)', () => {
  it('/notes a son manifeste, son icône et reste une adresse connue', () => {
    const m = JSON.parse(read('public/notes-manifest.json'));
    expect(m.name).toBe('Notes');
    expect(m.scope).toBe('/notes');
    expect(m.id).toBe('/notes');
    expect(read('server/seoPages.ts')).toContain('"/notes"');
    const srv = read('server.ts');
    expect(srv).toContain('/notes-manifest.json');
    expect(srv).toContain('<title>Notes</title>');
    expect(read('src/App.tsx')).toContain("=== '/notes'");
  });
});

describe('CSP : service worker rafraîchi et gstatic autorisé', () => {
  it('nouvelle version du service worker pour relire la politique CSP', () => {
    expect(read('public/sw.js')).toContain("SW_VERSION = 'v1.4.13'");
    expect(read('server.ts') + read('server/middleware/security.ts')).toContain('"https://www.gstatic.com"');
  });
});

describe('Page favorite : barre du haut identique à la barre du bas, Sentinelles retiré du choix', () => {
  it('la barre du haut affiche la page favorite choisie', () => {
    const top = read('src/components/Navigation/TopTabBar.tsx');
    expect(top).toContain('const chosenSlot = useBarSlot();');
    expect(top).toContain('onOpenNavSlot!(slotOption.target)');
    const app = read('src/App.tsx');
    expect(app).toContain('const openNavSlot = (target: string) =>');
    expect(app.match(/onOpenNavSlot=\{openNavSlot\}/g)?.length).toBe(2);
  });
  it('Sentinelles n’est plus proposé comme page favorite', () => {
    expect(read('src/components/Views/SettingsView.tsx')).toContain("NAV_SLOT_OPTIONS.filter(o => o.id !== 'sentinel'");
    expect(read('src/config/navSlot.ts')).toContain("o.id === raw && o.id !== 'sentinel'");
  });
});

describe('Corbeille compacte et SOS discret sans réseau', () => {
  it('bloc corbeille sur une seule ligne de boutons', () => {
    const v = read('src/components/Views/InboxView.tsx');
    expect(v).toContain('{d} j');
    expect(v).toContain('Tout supprimer</span>');
  });
  it('le SOS discret réactive l’envoi automatique au retour du réseau', () => {
    expect(read('src/services/DiscreetSosService.ts')).toContain('SOSRepository.initAutoSync()');
  });
});

describe('Trajet : message d’aide quand il n’y a personne à prévenir', () => {
  it('propose de créer le Cercle familial', () => {
    const f = read('src/components/Family/FamilyTripShare.tsx');
    expect(f).toContain('family-trip-hint');
    expect(f).toContain('Crée un Cercle familial pour prévenir tes proches');
    expect(read('src/App.tsx')).toContain("onOpenFamily={() => changeView('family'");
  });
});

describe('Mode discret : explication en 3 étapes simples', () => {
  it('page de préparation et réglages expliquent en 3 étapes numérotées', () => {
    const s = read('src/components/DiscreetSosScreen.tsx');
    expect(s).toContain('<Step n={1}>');
    expect(s).toContain('<Step n={3}>');
    expect(read('src/components/settings/DiscreetModeSettings.tsx')).toContain('discreet-steps');
  });
});

describe('Prolonger le mode Fondateur : durée choisie + code redemandé', () => {
  it('demande le code, plafonne à 168 h (7 jours) et n’agit que pour le vrai Fondateur actif', () => {
    const f = read('src/components/founder/FounderModeExtend.tsx');
    expect(f).toContain('verifyFounderPasscode(code)');
    expect(f).toContain('MAX_TOTAL_H = 168');
    expect(f).toContain('if (!isRealFounder || !active || !hasCode) return null;');
    expect(f).toContain('activateFounderMode(Date.now()');
    expect(read('src/components/Views/SettingsView.tsx')).toContain('<FounderModeExtend />');
  });
  it('les fichiers du Mode Fondateur ne sont pas modifiés par ce bouton', () => {
    expect(read('src/utils/founderMode.ts')).toContain('FOUNDER_MODE_DURATION_MS = 12 * 60 * 60 * 1000');
  });
});

describe('À propos : tous les réseaux sur une ligne, logo seul', () => {
  it('une seule ligne de logos, noms réservés aux lecteurs d’écran, contacts WhatsApp et e-mail conservés', () => {
    const a = read('src/components/Views/AboutAfriSOSView.tsx');
    expect(a).toContain('about-network-row');
    expect(a).toContain('flex-nowrap');
    expect(a).toContain('aria-label={n.label}');
    expect(a).toContain('Écrire sur WhatsApp');
    expect(a).toContain('mailto:');
    expect(a).toContain('<NetworkBadge kind={n.kind} size={44}');
  });
});

describe('À propos : le numéro de téléphone du Fondateur est affiché', () => {
  it('affiche le numéro configuré dans « Nous contacter » avec un lien d’appel', () => {
    const a = read('src/components/Views/AboutAfriSOSView.tsx');
    expect(a).toContain("contact?.phone");
    expect(a).toContain('data-testid="about-phone"');
    expect(a).toContain('href={`tel:');
  });
});

describe('Réglages : lien contact vers la page Qui est derrière AfriSOS', () => {
  it('Réglages ne répète plus les réseaux et renvoie vers la section contact', () => {
    const s = read('src/components/Views/SettingsView.tsx');
    expect(s).toContain('settings-contact-link');
    expect(s).toContain("afrisos_about_scroll");
    expect(s).not.toContain('Réseaux Officiels & Communauté AfriSOS');
    const a = read('src/components/Views/AboutAfriSOSView.tsx');
    expect(a).toContain('id="about-contact"');
    expect(a).toContain("afrisos_about_scroll");
  });
});

describe('Aide : carte coordonnées retirée, icône contact dans Réglages', () => {
  it('la page Aide ne répète plus les coordonnées et Réglages montre une icône', () => {
    const h = read('src/components/Views/HelpSupportView.tsx');
    expect(h).not.toContain('Coordonnées Officielles & Réseaux');
    const s = read('src/components/Views/SettingsView.tsx');
    expect(s).toMatch(/settings-contact-link[\s\S]{0,900}PhoneCall/);
  });
});

describe('Signaler : compte fondateur hors Mode Fondateur', () => {
  it('le menu de choix fondateur ne s’ouvre que si le Mode Fondateur est actif', () => {
    const s = read('src/App.tsx');
    expect(s).toContain('isSovereignFounder && founderModeActive && isSovereignSignalEnabled');
  });
});

describe('Bulle d’aide stable, photos plus légères, vidéo en économie de données', () => {
  it('la bulle choisit son côté une seule fois et ignore son propre défilement', () => {
    const s = read('src/components/ui/InfoBubble.tsx');
    expect(s).toContain('placementRef');
    expect(s).toContain('ref.current.contains(tgt)');
    expect(s).not.toContain('[compute, children]');
  });
  it('photos 1600 px / 0,75 par défaut, plus légères en économie de données', () => {
    const s = read('src/services/MediaUploadService.ts');
    expect(s).toContain('maxDimension = 1600, quality = 0.75');
    expect(s).toContain('preferLightUploads()');
    const v = read('src/utils/videoCompression.ts');
    expect(v).toContain('preferLightUploads() ? 720 : 1080');
    expect(v).toContain("ffmpeg.off('progress', onFfmpegProgress)");
  });
});

describe('Finalisation des vidéos par un service séparé (interrupteur)', () => {
  it('le serveur principal ne fait rien sans MEDIA_WORKER_URL / SECRET et ne lance que les fichiers émis à l’utilisateur', () => {
    const s = read('server.ts') + read('server/storage/storageRoutes.ts');
    expect(s).toContain('"/api/media/optimize"');
    expect(s).toContain('reason: "disabled"');
    expect(s).toContain('issued.uid !== uid');
    expect(s).toContain('rememberIssuedVideoKey(objectKey, uid)');
    expect(s).toContain('createHmac("sha256", workerSecret)');
  });
  it('le client demande la finalisation sans jamais bloquer ni échouer', () => {
    const m = read('src/services/MediaUploadService.ts');
    expect(m).toContain("'/api/media/optimize'");
    expect(m).toContain('/* bonus : sans gravité */');
  });
  it('le service ffmpeg est protégé et garde l’original si le gain est faible', () => {
    const w = read('media-worker/server.mjs');
    expect(w).toContain('timingSafeEqual');
    expect(w).toContain('KEY_RE');
    expect(w).toContain('MIN_SAVING = 0.15');
    expect(w).toContain("'-crf', '23'");
    expect(w).toContain('original conservé');
  });
});

describe('Aide : lien contact discret et textes à jour (photos/vidéos légères)', () => {
  it('la page Aide propose le lien contact vers la section contact', () => {
    const h = read('src/components/Views/HelpSupportView.tsx');
    expect(h).toContain('help-contact-link');
    expect(h).toContain("afrisos_about_scroll");
    expect(read('src/App.tsx')).toMatch(/onOpenLegalTexts=\{\(\) => changeView\('legal'\)\}\s+onOpenAbout=\{\(\) => changeView\('about'\)\}/);
  });
  it('la FAQ décrit les envois plus légers', () => {
    const f = read('src/services/faqConfigService.ts');
    expect(f).toContain('vidéos en 720p');
    expect(f).not.toContain('immatriculation type chauffeur attitré');
  });
});

describe('Support : assistant automatique dans la conversation', () => {
  it('le serveur répond dans la conversation sans liste de numéros', () => {
    const sv = read('server/support/supportRoutes.ts');
    expect(sv).toContain('supportBotAutoReply');
    expect(sv).toContain('senderRole: "BOT"');
    expect(read('src/components/Views/SupportChatView.tsx')).not.toContain('SupportAutoAssistant');
  });
});

describe('Fiche utilisateur (fondateur) : onglet Assistance avec archives', () => {
  it('liste toutes les conversations du citoyen et ouvre chaque archive en lecture seule', () => {
    const ui = read('src/components/founder/UserDossierModal.tsx');
    expect(ui).toContain("['assistance', '💬 Assistance']");
    expect(ui).toContain('dossier-support-list');
    expect(ui).toContain('Archive · clôturée');
    const srv = read('server/admin/userDossier.ts');
    expect(srv).toContain('/api/admin/users/:uid/support"');
    expect(srv).toContain('/api/admin/users/:uid/support/:convId"');
    expect(srv).toContain('.userId !== uid');
    expect(read('server.ts')).toContain('closedAt: new Date().toISOString()');
  });
});

describe('Aide : bouton WhatsApp avec icône dédiée', () => {
  it('utilise l’icône téléversée wa-contact', () => {
    const s = read('src/components/Views/HelpSupportView.tsx');
    expect(s).toContain('<NetworkBadge kind="wa-contact"');
    expect(s).toContain("networkIcons?.['wa-contact']");
  });
});

describe('Fondateur : alerte à l’écran quand un citoyen écrit au Support', () => {
  it('le bandeau est monté pour le fondateur', () => {
    expect(read('src/App.tsx')).toContain('<FounderSupportAlert');
    expect(read('src/components/founder/FounderSupportAlert.tsx')).toContain('unreadByFounder');
  });
});

describe('Raphaël : bouton Vitrine réservé au fondateur', () => {
  it('le bouton n’apparaît que pour le fondateur', () => {
    const s = read('src/components/Views/CopilotView.tsx');
    expect(s).toContain('{isFounderUser && (\n                <button\n                  type="button"\n                  data-testid="raphael-vitrine-button"');
    expect(s).toContain('<RaphaelVitrineModal');
  });
});

describe('Audit : correctifs rapides', () => {
  it('zoom autorisé, filtre websocket limité au développement, pas de secret de repli public', () => {
    const html = read('index.html');
    expect(html).not.toContain('user-scalable=no');
    expect(html).toContain('isLocalDev');
    expect(read('src/main.tsx')).toContain('import.meta.env.DEV');
    expect(read('server.ts')).not.toContain('afrisos-anon-commenters');
    expect(read('src/components/Views/MapView.tsx')).not.toContain('useAsTripPoint');
  });
});

describe('Audit : hook React hors try/catch', () => {
  it('FounderModules appelle useModuleRegistry directement', () => {
    const s = read('src/components/founder/FounderModules.tsx');
    expect(s).toContain('= useModuleRegistry();');
    expect(s).not.toMatch(/try \{\s*registryCtx = useModuleRegistry\(\)/);
  });
});

describe('Tests : jamais le vrai Firebase', () => {
  it('la config Firebase utilise un projet factice pendant les tests', () => {
    const s = read('src/config/firebase.ts');
    expect(s).toContain("IS_TEST_RUN ? 'demo-afrisos-tests'");
    expect(s).toContain('IS_TEST_RUN');
  });
});

describe('Support : interrupteur de l’assistant IA', () => {
  it('éteint par défaut, fournisseurs multiples, réglé par le fondateur', () => {
    const m = read('server/admin/supportBotSettings.ts');
    expect(m).toContain('enabled: false');
    for (const p of ['gemini', 'anthropic', 'openai']) expect(m).toContain(`"${p}"`);
    const sv = read('server.ts');
    expect(sv).toContain('if (!botCfg.enabled) return;');
    expect(sv).toContain('registerSupportBotSettingsRoutes(app');
    expect(read('src/components/founder/SupportCenter.tsx')).toContain('<SupportBotSettingsPanel />');
  });
});

describe('Raphaël : photos dans la conversation', () => {
  it('chaque message a sa photo à côté, et l’attente affiche « Raphaël réfléchit… »', () => {
    const s = read('src/components/Views/CopilotView.tsx');
    expect(s).toContain('<RaphaelChatAvatar />');
    expect(s).toContain('<UserChatAvatar');
    expect(s).toContain('Raphaël réfléchit…');
    expect(read('src/components/Copilot/ChatAvatars.tsx')).toContain("'appSettings', 'raphaelVitrine'");
  });
});

describe('Nettoyage : fichiers jamais utilisés retirés', () => {
  it('ces fichiers orphelins n’existent plus', () => {
    for (const f of ['src/services/SupportService.ts', 'src/services/SentinelDispatchService.ts', 'src/services/SupportAssistantService.ts', 'src/components/IncidentTrustCard.tsx', 'src/components/modals/LegalDocumentModal.tsx']) {
      expect(fs.existsSync(path.resolve(__dirname, '../../', f))).toBe(false);
    }
  });
});

describe('Barre du bas collée par défaut (flottante au choix), SOS à côté', () => {
  it('le style par défaut est collé au bas et SOS suit la barre', () => {
    expect(read('src/services/NavigationConfigService.ts')).toContain("DEFAULT_NAV_BAR_STYLE: NavBarStyle = 'fixed'");
    expect(read('src/components/Navigation/BottomNav.tsx')).toContain('--afrisos-sos-shift');
    expect(read('src/components/Views/HomeView.tsx')).toContain('var(--afrisos-sos-shift,0px)');
  });
});

describe('Barre du bas : jamais Sentinelles', () => {
  it('l\'emplacement libre retombe toujours sur Personnes disparues', () => {
    const hook = read('src/hooks/useBarSlot.ts');
    expect(hook).not.toContain("return 'sentinel'");
    expect(read('src/components/Navigation/BottomNav.tsx')).not.toContain(": 'Sentinelles'}");
  });
});

describe('Barre flottante : bouton plier/déplier toujours présent', () => {
  it('visible dès que la barre est flottante', () => {
    expect(read('src/components/Navigation/BottomNav.tsx')).toContain('const showCollapseToggle = !isFixedMode;');
  });
});

describe('Raphaël : photo dans l\'en-tête et visionneuse', () => {
  it('l\'icône de l\'en-tête est la photo, cliquable pour la voir', () => {
    expect(read('src/components/Views/CopilotView.tsx')).toContain('icon={RaphaelHeaderIcon}');
    expect(read('src/components/Copilot/ChatAvatars.tsx')).toContain('raphael-photo-viewer');
  });
});

describe('Vitrine Raphaël : recadrage et forme', () => {
  it('recadrage avant enregistrement, forme rond / carré arrondi, visionneuse sans grand fond noir', () => {
    const m = read('src/components/Copilot/RaphaelVitrineModal.tsx');
    expect(m).toContain('raphael-photo-cropper');
    expect(m).toContain('raphael-shape-rounded');
    const a = read('src/components/Copilot/ChatAvatars.tsx');
    expect(a).toContain('bg-black/45');
    expect(a).not.toContain('bg-black/85');
  });
});

describe('Raphaël : message d\'accueil de la Vitrine affiché', () => {
  it('le premier message utilise le texte de la Vitrine s\'il existe', () => {
    expect(read('src/components/Views/CopilotView.tsx')).toContain("msg.id === 'welcome_1' ? vitrineWelcome");
  });
});

describe('Nettoyage : ancien portefeuille et comparaisons mortes retirés', () => {
  it('WalletView n\'existe plus, les comparaisons impossibles non plus', () => {
    expect(fs.existsSync(path.resolve(__dirname, '../components/Views/WalletView.tsx'))).toBe(false);
    expect(read('src/App.tsx')).not.toContain("(target as string) === 'wallet'");
    expect(read('src/components/Views/IntelligenceView.tsx')).not.toContain("(effectivePlanId as string) !== 'FREE'");
  });
});

describe('Allègement : logos SVG et images inutilisées', () => {
  it('les logos SVG pèsent moins de 250 Ko et les 6 vieilles images ne sont plus là', () => {
    for (const f of ['afrisos-symbol.svg', 'afrisos-logo.svg', 'afrisos-master-logo.svg']) {
      expect(fs.statSync(path.resolve(__dirname, '../../public/branding/' + f)).size).toBeLessThan(250 * 1024);
    }
    expect(fs.existsSync(path.resolve(__dirname, '../assets/images/afrisos_logo_fix_1790488855318.jpg'))).toBe(false);
  });
});

describe('Crédit FCFA abandonné : plus de pop-up de recharge', () => {
  it('le pop-up de recharge du crédit FCFA n\'existe plus ; cartes cadeau/codes conservées', () => {
    expect(fs.existsSync(path.resolve(__dirname, '../components/Wallet/SaspayRechargePopup.tsx'))).toBe(false);
    expect(fs.existsSync(path.resolve(__dirname, '../components/Wallet/RechargeCodesCard.tsx'))).toBe(true);
    expect(fs.existsSync(path.resolve(__dirname, '../components/Wallet/ProtectionGiftCard.tsx'))).toBe(true);
  });
});

describe('Découpage de server.ts : le Support a son propre fichier', () => {
  it('les 4 routes Support sont dans server/support et server.ts les branche', () => {
    const sup = read('server/support/supportRoutes.ts');
    for (const r of ['/api/support/message', '/api/admin/support/reply', '/api/admin/support/close', '/api/support/read']) {
      expect(sup).toContain(r);
    }
    const sv = read('server.ts');
    expect(sv).toContain('registerSupportRoutes(app,');
    expect(sv).toContain('export const handleSupportMessage');
    expect(sv).not.toContain('supportBotAutoReply');
    expect(sv).not.toContain('"/api/support/message"');
  });
});

describe('Raphaël : sa photo partout, badge Maintenance bien placé', () => {
  it('la photo est sur la page « bientôt disponible » ; le menu garde l\'icône robot dessinée', () => {
    expect(read('src/components/ModuleStatusGuard.tsx')).toContain('RaphaelChatAvatar');
    const d = read('src/components/Navigation/LeftDrawer.tsx');
    expect(d).not.toContain('RaphaelChatAvatar');
    expect(d).toContain('<Bot className="w-4 h-4" />');
  });
  it('le badge du Chat Assistance est rattaché à son bouton (relative)', () => {
    const d = read('src/components/Navigation/LeftDrawer.tsx');
    expect(d).toMatch(/onOpenSupportChat\(\);\s*\}\}\s*className="relative w-full p-2\.5/);
  });
});

describe('Découpage de server.ts (2/n) : reçus e-mail dans server/receipts', () => {
  it('les fonctions de reçus sont dans leur fichier et server.ts les branche', () => {
    const r = read('server/receipts/receipts.ts');
    for (const f of ['isReceiptAutoSendEnabled', 'deliverReceiptEmail', 'createReceiptAndSend', 'retryFailedReceipts']) {
      expect(r).toContain(`async function ${f}`);
    }
    const sv = read('server.ts');
    expect(sv).toContain('createReceiptHelpers({');
    expect(sv).not.toContain('async function deliverReceiptEmail');
    expect(sv).not.toContain('async function createReceiptAndSend');
  });
});

describe('Découpage de server.ts (3/n) : passerelle SMS/USSD dans server/sms', () => {
  it('les routes SMS et USSD sont dans leur fichier, désactivées par défaut, et server.ts les branche', () => {
    const g = read('server/sms/smsUssdGateway.ts');
    expect(g).toContain('/api/sms/inbound');
    expect(g).toContain('/api/ussd/callback');
    expect(g).toContain('smsUssdEnabled');
    expect(g).toContain('timingSafeEqual');
    const sv = read('server.ts');
    expect(sv).toContain('registerSmsUssdRoutes(app,');
    expect(sv).not.toContain('"/api/sms/inbound"');
    expect(read('server/phone/phoneRoutes.ts')).toContain('"/api/founder/ussd/simulate"');
  });
});

describe('Découpage de server.ts (4/n) : Radar des coupures dans server/outage', () => {
  it('les 7 routes du radar sont dans leur fichier et server.ts le branche', () => {
    const o = read('server/outage/outageRoutes.ts');
    for (const r of ['/api/outage/report', '/api/outage/status', '/api/outage/cancel', '/api/admin/outage/delete']) {
      expect(o).toContain(r);
    }
    const sv = read('server.ts');
    expect(sv).toContain('registerOutageRoutes(app,');
    expect(sv).not.toContain('app.post("/api/outage/report"');
  });
});

describe('Découpage de server.ts (5/n) : compte citoyen dans server/account', () => {
  it('consentement, âge, quartier, fin d\'accueil : dans leur fichier ; chaque module branché est importé', () => {
    const a = read('server/account/accountRoutes.ts');
    for (const r of ['/api/consent', '/api/age/status', '/api/age/confirm', '/api/profile/home-zone', '/api/profile/welcome-done']) {
      expect(a).toContain(r);
    }
    const sv = read('server.ts');
    expect(sv).not.toContain('app.post("/api/consent"');
    // Garde-fou : tout module découpé appelé dans server.ts doit y être importé
    for (const [fn, file] of [
      ['registerSupportRoutes', './server/support/supportRoutes'],
      ['createReceiptHelpers', './server/receipts/receipts'],
      ['registerSmsUssdRoutes', './server/sms/smsUssdGateway'],
      ['registerOutageRoutes', './server/outage/outageRoutes'],
      ['registerProBusinessRoutes', './server/pro/proBusiness'],
      ['registerVerificationRoutes', './server/verification/verificationRoutes'],
      ['registerAvatarCatalogRoutes', './server/avatars/avatarCatalog'],
      ['registerAvatarTokenGrantRoutes', './server/avatars/avatarTokenGrant'],
      ['registerFounderBackfillRoutes', './server/identity/founderBackfillRoutes'],
      ['registerAuthEmailRoutes', './server/auth/authEmailRoutes'],
      ['registerAvatarPurchaseRoutes', './server/avatars/avatarPurchases'],
      ['registerAvatarEquipRoutes', './server/avatars/avatarEquip'],
      ['registerIntegrityRoutes', './server/integrity/integrityRoutes'],
      ['registerReportAnalyzeRoutes', './server/community/reportAnalyze'],
      ['registerAccountRoutes', './server/account/accountRoutes'],
      ['registerServiceRequestRoutes', './server/services/serviceRequests'],
      ['registerPhoneRoutes', './server/phone/phoneRoutes'],
      ['registerFounderDeviceRoutes', './server/founder/founderDevices'],
      ['registerFounderSettingsRoutes', './server/founder/founderSettings'],
      ['registerFounderNotifyRoutes', './server/founder/founderNotify'],
      ['registerPushRoutes', './server/push/pushRoutes'],
      ['registerScamAdminRoutes', './server/scam/scamAdminRoutes'],
      ['registerSecurityPackRoutes', './server/security/securityPack'],
      ['registerWatcherNumberRoutes', './server/watcher/watcherNumbers'],
      ['registerAuthorNotificationRoutes', './server/notifications/authorNotifications'],
      ['createMissingPersons', './server/missing/missingPersons'],
      ['registerScamCheckRoutes', './server/scam/scamCitizenRoutes'],
      ['registerScamReportRoute', './server/scam/scamCitizenRoutes'],
      ['registerSignedUrlRoutes', './server/storage/signedUrlRoutes'],
      ['registerNeighborhoodRoutes', './server/community/neighborhood'],
      ['registerReferralRoutes', './server/community/referral'],
      ['registerCommunityExtraRoutes', './server/community/communityExtras'],
      ['registerAccountTrashRoutes', './server/account/accountTrash'],
      ['registerStyleShopRoutes', './server/style/styleShop'],
      ['registerWheelRoutes', './server/wheel/wheelRoutes'],
      ['registerCommunicationsRoutes', './server/communications/communicationsRoutes'],
      ['registerEarlySecurityMiddleware', './server/middleware/security'],
      ['registerCorsMiddleware', './server/middleware/security'],
      ['registerSeoAndHostRoutes', './server/routes/seoAndHostRoutes'],
      ['registerLockdownAndHealthRoutes', './server/routes/healthAndLockdownRoutes'],
      ['createSaspayDeps', './server/wallet/saspayDeps'],
      ['registerWalletRoutes', './server/wallet/walletRoutes'],
      ['registerCommerceRoutes', './server/wallet/commerceRoutes'],
    ]) {
      expect(sv).toContain(`${fn}(`);
      expect(sv).toMatch(new RegExp(`\\b${fn}\\b[^;]*from "${file.replace(/[.\/]/g, '\\$&')}";`));
    }
  });
});

describe('Vitrine Raphaël : outil de recadrage', () => {
  it("le recadrage n'utilise pas les variables de l'écran parent (plantage évité)", () => {
    const s = read('src/components/Copilot/RaphaelVitrineModal.tsx');
    const start = s.indexOf('const PhotoCropper');
    const end = s.indexOf('export const RaphaelVitrineModal');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(s.slice(start, end)).not.toContain('cropFile');
    expect(s.slice(end)).toContain('cropFile && <PhotoCropper');
  });
});
