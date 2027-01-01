import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('Connexions en direct (Fondateur)', () => {
  it('le module est masqué par défaut', () => {
    const m = CANONICAL_DEFAULT_MODULES.find((x) => x.id === 'founder_live_connections');
    expect(m).toBeTruthy();
    expect(m!.status).toBe('HIDDEN');
    expect(m!.isCitizenVisible).toBe(false);
  });
  it('la liste est réservée au Fondateur et le suivi dépend de l’interrupteur', () => {
    const s = read('server.ts') + read('server/community/communityExtras.ts');
    const block = s.slice(s.indexOf('/api/founder/connections'), s.indexOf('statistiques de la communauté'));
    expect(block).toContain('getFounderUids');
    expect(block).toContain('Réservé au Fondateur');
    expect(s).toContain('isLiveConnectionsOn');
  });
  it('le bouton flottant n’est affiché que sur la Vue Souveraine', () => {
    expect(read('src/components/founder/FounderCenter.tsx')).toContain("activeTab === 'overview' && <FounderLiveConnections />");
  });
});

describe('Connexions en direct : invisible pour Raphaël et les citoyens', () => {
  it('le module est exclu de la liste des modules donnée à Raphaël', () => {
    expect(read('server.ts')).toContain("mKey !== 'founder_live_connections'");
  });
});

describe('Connexions en direct : comptes supprimés séparés', () => {
  it('une 4e liste isole les comptes supprimés ou inexistants', () => {
    const s = read('server.ts') + read('server/community/communityExtras.ts');
    expect(s).toContain('removed: removed.sort');
    expect(s).toContain('PENDING_DELETION');
    expect(read('src/components/founder/FounderLiveConnections.tsx')).toContain('Supprimés / inexistants');
  });
});

describe('Signalements de publications visibles par le Fondateur', () => {
  it('la liste « Signalées » ne dépend plus d’un statut FLAGGED que le serveur ne pose jamais', () => {
    const m = read('src/components/founder/ModerationCenter.tsx');
    const h = read('src/hooks/useFounderPendingCounts.ts');
    expect(m).toContain("where('reportCount', '>', 0)");
    expect(h).toContain("where('reportCount', '>', 0)");
  });
});

describe('Parrainage : bonus piloté par le Fondateur', () => {
  const s = read('server/community/referral.ts');
  it('les routes de bonus sont réservées au Fondateur et refusent un bonus à 0', () => {
    const block = s.slice(s.indexOf('/api/founder/referral/settings'));
    expect((block.match(/verifyFounderAuth/g) || []).length).toBeGreaterThanOrEqual(4);
    expect(block).toContain("Définis d'abord le bonus");
    expect(block).toContain('Conditions non remplies');
    expect(block).toContain('rewardStatus: "GRANTED"');
  });
  it('le bouton Parrainage du profil dépend des modules activés par le Fondateur', () => {
    expect(read('src/components/Views/ProfileView.tsx')).toContain("checkVisible('community_trust') && checkVisible('referral')");
  });
});

describe('Campagnes automatiques + annonces dans Communication & Alertes', () => {
  const s = read('server.ts') + read('server/communications/communicationsRoutes.ts');
  it('le module campagnes est masqué par défaut et le moteur l’ignore tant qu’il n’est pas actif', () => {
    const m = CANONICAL_DEFAULT_MODULES.find((x) => x.id === 'campaigns');
    expect(m?.status).toBe('HIDDEN');
    expect(s).toContain('if (!(await isModuleStatusActive("campaigns"))) return;');
  });
  it('chaque palier n’est versé qu’une fois et respecte le plafond', () => {
    expect(s).toContain('campaignRewards');
    expect(s).toContain('granted + tokens > budget');
    expect(s).toContain('if (rs.exists) return "DONE";');
  });
  it('les routes de gestion sont réservées au Fondateur', () => {
    const block = s.slice(s.indexOf('/api/founder/communications'), s.indexOf('grantCampaignTier'));
    expect((block.match(/verifyFounderAuth/g) || []).length).toBeGreaterThanOrEqual(7);
  });
  it('les annonces vont dans Communication & Alertes, pas dans les notifications', () => {
    expect(read('src/components/Views/CommunicationsView.tsx')).toContain('CommunicationsService.list()');
    expect(read('src/components/Navigation/LeftDrawer.tsx')).toContain('commUnread');
  });
});

describe('Boutique de style (jetons)', () => {
  const s = read('server.ts') + read('server/style/styleShop.ts');
  it('le module est masqué par défaut', () => {
    expect(CANONICAL_DEFAULT_MODULES.find((x) => x.id === 'style_shop')?.status).toBe('HIDDEN');
  });
  it('l’achat vérifie le prix, le solde et la possession dans une transaction', () => {
    const b = s.slice(s.indexOf('/api/style/purchase'), s.indexOf('/api/style/equip'));
    expect(b).toContain('runTransaction');
    expect(b).toContain('PRICE_CHANGED');
    expect(b).toContain('INSUFFICIENT_FUNDS');
    expect(b).toContain('OWNED');
    expect(b).toContain('gateStyleShop');
  });
  it('on ne peut équiper qu’un article possédé, et le Fondateur règle les prix', () => {
    expect(s).toContain("Tu ne possèdes pas cet article.");
    const f = s.slice(s.indexOf('/api/founder/style/settings'));
    expect(f).toContain('verifyFounderAuth');
  });
  it('le catalogue a des prix entiers positifs et des identifiants uniques', async () => {
    const { STYLE_CATALOG } = await import('../shared/styleShop');
    const ids = STYLE_CATALOG.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    STYLE_CATALOG.forEach((i) => { expect(Number.isInteger(i.price) && i.price > 0).toBe(true); });
  });
});

describe('Boutique de style : ventes et éditions limitées', () => {
  const s = read('server.ts') + read('server/style/styleShop.ts');
  it('les ventes sont comptées dans la même transaction que l’achat', () => {
    const b = s.slice(s.indexOf('/api/style/purchase'), s.indexOf('/api/style/equip'));
    expect(b).toContain('styleStats');
    expect(b).toContain('EDITION_CLOSED');
  });
  it('le tableau de ventes est réservé au Fondateur', () => {
    const b = s.slice(s.indexOf('/api/founder/style/stats'), s.indexOf('/api/founder/style/stats') + 400);
    expect(b).toContain('verifyFounderAuth');
  });
  it('les annonces de boutique vont dans Communication & Alertes', () => {
    expect(read('src/components/founder/StyleShopAdmin.tsx')).toContain('CommunicationsService.founderPublish');
  });
});

describe('Roue Fondateur sur chaque nouvelle fonction', () => {
  it('Communauté de confiance, Boutique de style et Connexions en direct ont leur roue', () => {
    expect(read('src/components/Views/CommunityTrustView.tsx')).toContain('<FounderModuleGear');
    expect(read('src/components/Views/ProfileView.tsx')).toContain("ids={['style_shop']}");
    const g = read('src/components/founder/FounderModuleGear.tsx');
    expect(g).toContain("'founder_live_connections'");
    expect(g).toContain("'campaigns'");
  });
});

describe('Parrainage : carte directe sur le profil', () => {
  it('le code et les boutons de partage s’affichent sur le profil, sans changer de page', () => {
    const p = read('src/components/Views/ProfileView.tsx');
    expect(p).toContain('<ReferralCard');
    const c = read('src/components/profile/ReferralCard.tsx');
    expect(c).toContain('wa.me');
    expect(c).toContain('facebook.com/sharer');
  });
});

describe('Parrainage autonome (sans Communauté de confiance)', () => {
  it('le module referral_share est masqué par défaut et sans parent', () => {
    const m = CANONICAL_DEFAULT_MODULES.find((x) => x.id === 'referral_share');
    expect(m?.status).toBe('HIDDEN');
    expect((m as any)?.parentId).toBeUndefined();
  });
  it('le serveur accepte referral_share seul pour le code et la saisie de code', () => {
    const s = read('server.ts') + read('server/wheel/wheelRoutes.ts');
    expect(s).toContain('gateReferral');
    expect(s).not.toContain('gateCommunity(req, res, "referral"');
  });
  it('la carte du profil dépend de referral_share', () => {
    expect(read('src/components/Views/ProfileView.tsx')).toContain("checkVisible('referral_share')");
  });
});

describe('Roue à jetons', () => {
  it('le module est masqué par défaut', () => {
    const m = CANONICAL_DEFAULT_MODULES.find((x) => x.id === 'wheel_fortune');
    expect(m?.status).toBe('HIDDEN');
    expect(m?.isCitizenVisible).toBe(false);
  });
  it('le retour moyen par défaut reste sous le plafond, le jackpot est quasi impossible et les gros lots sont très rares', async () => {
    const { WHEEL_PRIZES, WHEEL_DEFAULTS, WHEEL_MAX_RETURN_RATIO, wheelExpectedReturn, WHEEL_SECTORS } = await import('../shared/wheelFortune');
    const weights = Object.fromEntries(WHEEL_PRIZES.map((p) => [p.id, p.weight]));
    const ev = wheelExpectedReturn({ ...WHEEL_DEFAULTS, weights });
    expect(ev).toBeLessThan(WHEEL_DEFAULTS.cost * WHEEL_MAX_RETURN_RATIO);
    const normal = WHEEL_PRIZES.filter((p) => !p.oneIn);
    const total = normal.reduce((a, p) => a + p.weight, 0);
    expect(normal.find((p) => p.id === 'rien')!.weight / total).toBeGreaterThanOrEqual(0.75);
    const jackpot = WHEEL_PRIZES.find((p) => p.id === 't1m')!;
    expect(jackpot.oneIn!).toBeGreaterThanOrEqual(10_000_000_000);
    expect(jackpot.weight).toBe(0);
    expect(normal.find((p) => p.id === 't10000')!.weight / total).toBeLessThan(0.0001);
    expect(new Set(WHEEL_SECTORS).size).toBe(WHEEL_SECTORS.length);
    expect(WHEEL_SECTORS.length).toBe(WHEEL_PRIZES.length);
  });
  it('le serveur tire au sort côté serveur, exige les CGU et refuse un réglage trop généreux', () => {
    const s = read('server.ts') + read('server/wheel/wheelRoutes.ts');
    expect(s).toContain('gateWheel');
    expect(s).toContain('crypto.randomInt');
    expect(s).toContain('TOS_REQUIRED');
    expect(s).toContain('WHEEL_MAX_RETURN_RATIO');
    expect(s).toContain("mKey !== 'wheel_fortune'");
  });
  it('les CGU sont affichées avant le premier tour et restent consultables ensuite', () => {
    const w = read('src/components/profile/WheelModal.tsx');
    expect(w).toContain('acceptTos');
    expect(w).toContain('ScrollText');
    expect(w).not.toContain('18 ans');
    expect(read('src/shared/wheelFortune.ts')).not.toContain('hasard');
    expect(read('src/shared/wheelFortune.ts')).toContain('JAMAIS être retirés');
  });
  it('bouton profil + roue Fondateur + panneau admin', () => {
    expect(read('src/components/Views/ProfileView.tsx')).toContain("checkVisible('wheel_fortune')");
    expect(read('src/components/Views/ProfileView.tsx')).toContain("'wheel_fortune'");
    expect(read('src/components/founder/FounderCenter.tsx')).toContain('<WheelAdmin');
    expect(read('src/components/founder/FounderModuleGear.tsx')).toContain("'wheel_fortune'");
  });
});

describe('Roue : pas de double roue sur la page Communauté', () => {
  it('le garde cache sa roue quand la page a la sienne', () => {
    expect(read('src/components/ModuleStatusGuard.tsx')).toContain('hideGear');
    expect(read('src/App.tsx')).toContain('moduleId="community_trust" hideGear');
  });
});

describe('Rappel « jetons non retirables » sur chaque écran de jetons', () => {
  it.each([
    'src/components/profile/WheelModal.tsx',
    'src/components/profile/StyleShopModal.tsx',
    'src/components/profile/ReferralCard.tsx',
    'src/components/CustomWatcherNumberModal.tsx',
    'src/components/Avatars/AvatarShopModal.tsx',
    'src/components/Wallet/CosmeticTokenSatchelModal.tsx'
  ])('%s affiche TokenTermsNotice', (f) => {
    expect(read(f)).toContain('<TokenTermsNotice');
  });
});

describe('Boutique de style : la bannière équipée se voit', () => {
  it('bannière visible et profil rafraîchi après achat/équipement', () => {
    const p = read('src/components/Views/ProfileView.tsx');
    expect(p).toContain('equipped-banner');
    expect(p).toContain('onChanged=');
    expect(read('src/components/profile/StyleShopModal.tsx')).toContain('onChanged?.()');
  });
});

describe('Boutique de style : le profil reçoit les articles équipés', () => {
  it('AuthContext copie les champs style* du profil Firestore', () => {
    const a = read('src/context/AuthContext.tsx');
    expect(a).toContain('styleBanner: uData?.styleBanner');
    expect(a).toContain('styleAmbiance: uData.styleAmbiance');
  });
});

describe('Liste de publications : pas de pile de vidéos', () => {
  it('l’aperçu vidéo sans affiche ne charge la vidéo que lorsque la carte est visible', () => {
    const f = read('src/components/shared/FeedCard.tsx');
    expect(f).toContain('VisibleOnlyVideoThumb');
    expect(f).toContain('IntersectionObserver');
  });
});

describe('Réglages de Raphaël : les voix achetées agissent vraiment', () => {
  it('carte de voix équipée, test avec la voix équipée, réglages gratuits réduits', async () => {
    const c = read('src/components/Views/CopilotView.tsx');
    expect(c).toContain('<RaphaelVoiceShelf');
    expect(c).toContain('equippedVoice?.rate');
    const sh = read('src/components/Copilot/RaphaelVoiceShelf.tsx');
    expect(sh).toContain("StyleService.equip('voice', null)");
    expect(sh).toContain('StyleService.purchase');
    const { FREE_VOICE_PRESETS } = await import('../components/Copilot/RaphaelVoiceShelf');
    expect(FREE_VOICE_PRESETS.length).toBe(2);
    const { STYLE_CATALOG } = await import('../shared/styleShop');
    expect(STYLE_CATALOG.some((i) => i.id === 'vo_alerte')).toBe(true);
  });
});

describe('Mes publications : barres de date collées sous l’en-tête', () => {
  it('la position est mesurée sur l’en-tête réel, plus de valeur fixe', () => {
    const v = read('src/components/Views/MyPublicationsView.tsx');
    expect(v).toContain('dateBarTop');
    expect(v).not.toContain('sticky top-14');
  });
});

describe('Signalement : les précisions de « Plus d’options » arrivent jusqu’à la carte', () => {
  it('details est transmis du signalement aux trois conversions vers la carte', () => {
    expect(read('src/types.ts')).toMatch(/interface Incident \{[\s\S]{0,400}details\?: string/);
    expect(read('src/services/PublicationService.ts')).toContain('details: inc.details');
    expect(read('src/components/Views/MyPublicationsView.tsx')).toContain('details: item.incidentData?.details');
    expect(read('src/components/Views/HomeView.tsx')).toContain('details: inc?.details');
  });
});

describe('Thème clair : pas de blocs noirs dans le Fondateur', () => {
  it('surfaces sombres supplémentaires ramenées en ivoire et thème Fondateur gardé sur <html>', () => {
    const css = read('src/index.css');
    expect(css).toContain('.light .bg-\\[\\#0F141F\\]');
    expect(css).toContain('.light .bg-slate-900');
    const f = read('src/components/founder/FounderCenter.tsx');
    expect(f).toContain('MutationObserver');
    expect(f).toContain("attributeFilter: ['class']");
  });
});

describe('Signalement : précisions organisées + roue plus avare', () => {
  it('nombre de personnes, nature du témoignage et heure des faits sont dans les précisions', () => {
    const r = read('src/components/Views/ReportView.tsx');
    expect(r).toContain('PEOPLE_COUNT_OPTIONS');
    expect(r).toContain('peopleCountSub.active');
    expect(r).toContain('witnessTypeSub.active');
    expect(r).toContain('incidentTimeSub.active');
    expect(r).toContain('Quand les faits ont-ils eu lieu ?');
  });
  it('la roue rend moins de 40 % de la mise et un petit bonus n’est pas présenté comme une victoire', async () => {
    const { WHEEL_PRIZES, WHEEL_DEFAULTS, wheelExpectedReturn } = await import('../shared/wheelFortune');
    const weights = Object.fromEntries(WHEEL_PRIZES.map((p) => [p.id, p.weight]));
    expect(wheelExpectedReturn({ ...WHEEL_DEFAULTS, weights }) / WHEEL_DEFAULTS.cost).toBeLessThan(0.4);
    expect(WHEEL_PRIZES.find((p) => p.id === 'rien')!.weight).toBeGreaterThanOrEqual(6000);
    expect(read('src/components/profile/WheelModal.tsx')).toContain('Petit bonus');
  });
});

describe('Défilement : le garde de module ne bloque plus les pages', () => {
  it('en mode inspection Fondateur, le garde n’ajoute aucune boîte dans la mise en page', () => {
    const g = read('src/components/ModuleStatusGuard.tsx');
    expect(g).toContain('data-testid="module-guard-inspection"');
    expect(g).not.toContain('<div className="w-full flex flex-col flex-1">');
    expect(g).not.toContain('<div className="flex-1 w-full pb-8">');
  });
  it('page Trajet : cartes non écrasées et trajet réel envoyé à la carte', () => {
    const t = read('src/components/Views/TripProtectionView.tsx');
    expect(t).toContain('[&>*]:shrink-0');
    expect(t).toContain('sameSpot');
    expect(t).toContain('await TripDecisionService.analyzeTrip');
  });
});

describe('Suivi de trajet : pas de boucle GPS', () => {
  it('le minuteur ne dépend plus du trajet actif et ne lance qu’une synchronisation à la fois', () => {
    const t = read('src/components/Views/TripProtectionView.tsx');
    expect(t).toContain('activeTripRef');
    expect(t).toContain('syncInFlightRef');
    expect(t).toContain('}, [isLiveTracking, effectiveCity]);');
    expect(t).not.toContain('[isLiveTracking, effectiveCity, activeTrip, selectedDest, incidents]');
  });
});

describe('Carte : les pop-ups restent au-dessus des éléments flottants', () => {
  it('la fiche Raphaël est montée hors de la carte et les boutons flottants se cachent quand elle est ouverte', () => {
    const m = read('src/components/Views/MapView.tsx');
    expect(m).toContain("createPortal(");
    expect(m).toContain('document.body');
    expect((m.match(/isCopilotOpen \? 'invisible pointer-events-none'/g) || []).length).toBeGreaterThanOrEqual(5);
  });
});

describe('Carte : pop-ups de l’application toujours au-dessus', () => {
  it('la carte et ses couches Leaflet sont isolées (pas de z-index qui déborde)', () => {
    expect(read('src/components/Views/MapView.tsx')).toContain('data-testid="map-root" className="relative isolate');
    expect(read('src/index.css')).toMatch(/\.leaflet-container\s*\{\s*isolation:\s*isolate;/);
  });
});


describe('Avatars anonymes et animations de style', () => {
  it('la galerie d\'avatars publics compte au moins 20 choix, ids uniques, tous reconnus comme avatars simples', async () => {
    const { PUBLIC_ROBOT_AVATARS, isSimplePublicAvatarUrl } = await import('../utils/publicIdentity');
    expect(PUBLIC_ROBOT_AVATARS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(PUBLIC_ROBOT_AVATARS.map((a) => a.id)).size).toBe(PUBLIC_ROBOT_AVATARS.length);
    expect(PUBLIC_ROBOT_AVATARS.every((a) => isSimplePublicAvatarUrl(a.url))).toBe(true);
  });
  it('les bandeaux et ambiances ont une animation qui respecte la réduction de mouvement', () => {
    const css = read('src/index.css');
    expect(css).toContain('.afri-banner-animated');
    expect(css).toContain('.afri-ambiance-float');
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.afri-banner-animated/);
  });
});


describe('Fonds d\'écran animés et réglage « Réduire les animations »', () => {
  it('le catalogue a des fonds d\'écran dont chaque scène existe, et la catégorie est branchée', async () => {
    const { STYLE_CATALOG, STYLE_KINDS, WALLPAPER_SCENES, styleFieldForKind } = await import('../shared/styleShop');
    const wps = STYLE_CATALOG.filter((i) => i.kind === 'wallpaper');
    expect(wps.length).toBeGreaterThanOrEqual(6);
    expect(wps.every((i) => i.value && WALLPAPER_SCENES[i.value])).toBe(true);
    expect(STYLE_KINDS.some((k) => k.id === 'wallpaper')).toBe(true);
    expect(styleFieldForKind('wallpaper')).toBe('styleWallpaper');
  });
  it('le champ styleWallpaper est copié dans le profil (AuthContext) et le fond est derrière la vue', () => {
    const auth = read('src/context/AuthContext.tsx');
    expect((auth.match(/styleWallpaper:/g) || []).length).toBeGreaterThanOrEqual(2);
    const layout = read('src/components/Navigation/AndroidPageLayout.tsx');
    expect(layout).toContain('{backdrop}');
    expect(read('src/index.css')).toContain('.afri-has-wallpaper > main');
  });
  it('le fond d\'écran est limité au module boutique de style, hors invités, et visible dans les deux thèmes', () => {
    expect(read('src/App.tsx')).toMatch(/!isGuest && isModuleCitizenVisible\('style_shop'\)/);
    expect(read('src/index.css')).toContain('.light .afri-wp-scrim');
    expect(read('src/index.css')).not.toMatch(/\.light \.afri-wallpaper\s*\{\s*display:\s*none/);
  });
  it('Paramètres : interrupteur « Réduire les animations » relié au réglage stocké', () => {
    expect(read('src/components/Views/SettingsView.tsx')).toContain('data-testid="reduce-motion-toggle"');
    expect(read('src/utils/reduceMotion.ts')).toContain("classList.toggle('afri-reduce-motion'");
    expect(read('src/main.tsx')).toContain('initReduceMotion()');
    expect(read('src/index.css')).toContain('html.afri-reduce-motion .afri-wp-particle');
  });
});

describe('Agrandir une vidéo du fil : même lecture, pas de double lecture', () => {
  it('le fil capture la position, met sa vidéo en pause et la transmet à la visionneuse', () => {
    const feed = read('src/components/shared/FeedCard.tsx');
    expect(feed).toContain('feedVideoRef');
    expect(feed).toMatch(/el\.currentTime/);
    expect(feed).toMatch(/el\.pause\(\)/);
    expect(feed).toMatch(/onZoomMedia\(url, 'VIDEO', \{ startTime, autoPlay \}\)/);
    // le bouton Agrandir et le clic sur la carte passent par la même fonction
    expect((feed.match(/openZoomMedia\(/g) || []).length).toBeGreaterThanOrEqual(3);
  });
  it('la visionneuse reprend à la position reçue et relance la lecture seulement si elle était en cours', () => {
    const viewer = read('src/components/shared/MediaZoomViewer.tsx');
    expect(viewer).toContain('v.currentTime = startTime');
    expect(viewer).toMatch(/if \(autoPlay\)/);
    expect(read('src/components/Views/HomeView.tsx')).toContain('startTime={zoomResume?.startTime}');
    expect(read('src/components/Views/PublicationsView.tsx')).toContain('autoPlay={zoomResume?.autoPlay}');
  });
});

describe('Écran de démarrage : silhouette d\'Abidjan plus réaliste', () => {
  it('utilise la nouvelle silhouette, garde l\'animation et reste sans pyramide', () => {
    const splash = read('src/components/auth/SplashScreen.tsx');
    expect(splash).toContain('<AbidjanSkyline />');
    expect(splash).toContain('clipPath: `inset(0 ${100 - displayPercent}% 0 0)`');
    const sky = read('src/components/auth/AbidjanSkyline.tsx');
    expect(sky).toContain('skyWindows');
    expect(sky).toContain('PYLONS');
    expect(sky.toLowerCase()).not.toMatch(/<[a-z]+[^>]*pyramide/);
    expect(sky).toMatch(/prefers-reduced-motion: reduce/);
  });
});


describe('Écran de démarrage : avion qui survole la ville', () => {
  it('l\'avion est monté dans le splash, hors du volet de révélation, et respecte la réduction des animations', () => {
    const splash = read('src/components/auth/SplashScreen.tsx');
    expect(splash).toContain('<SkylinePlane />');
    expect(splash.indexOf('<SkylinePlane />')).toBeLessThan(splash.indexOf('<AbidjanSkyline />'));
    const plane = read('src/components/auth/SkylinePlane.tsx');
    expect(plane).toContain('prefers-reduced-motion: reduce');
    expect(plane).toContain('html.afri-reduce-motion .skyline-plane');
  });
});


describe('Parrainage : cadeau de bienvenue, récompense du parrain quand le filleul est actif', () => {
  const server = read('server.ts') + read('server/community/referral.ts');
  it('le filleul reçoit son cadeau une seule fois, après email vérifié', () => {
    expect(server).toContain('const grantReferralWelcome');
    expect(server).toContain('refereeWelcomeGranted');
    expect(server).toMatch(/if \(!authRec\?\.emailVerified\) continue;/);
    expect(server).toContain('const granted = await processReferralRewards(authUser.uid);');
  });
  it('le parrain n\'est récompensé que si le filleul a fait une action, avec un plafond par parrain', () => {
    expect(server).toMatch(/if \(!hasAction\) continue;/);
    expect(server).toContain('maxRewardedPerReferrer');
    expect(server).toContain('rewardStatus: "CAPPED"');
    expect(server).toContain('grantReferrerReward(refereeUid, settings.tokensReferrer)');
  });
  it('les récompenses automatiques respectent le module et l\'interrupteur Fondateur', () => {
    expect(server).toContain('const isReferralModuleActiveNow');
    expect(server).toMatch(/if \(!settings\.autoRewards\) return out;/);
    expect(server).toMatch(/if \(!\(await isReferralModuleActiveNow\(\)\)\) return out;/);
    expect(read('src/components/founder/CommunityTrustCenter.tsx')).toContain('data-testid="referral-auto-rewards"');
  });
  it('la validation manuelle ne redonne pas la bienvenue deux fois', () => {
    expect(server).toContain('red.refereeWelcomeGranted ? 0 : settings.tokensReferee');
  });
  it('la question « as-tu un code ? » est montée sur l\'accueil, une seule fois, et peut être passée', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('<ReferralWelcomePrompt');
    expect(app).toContain("onHome={activeTab === 'home' && secondaryView === 'none'}");
    const prompt = read('src/components/profile/ReferralWelcomePrompt.tsx');
    expect(prompt).toContain('afrisos_referral_prompt_');
    expect(prompt).toContain('Passer');
    expect(prompt).toContain('referralStatus()');
    expect(server).toContain('app.get("/api/referral/status"');
  });
});

describe('Formulaire prestataire détaillé + classement des dossiers', () => {
  it('le module partagé classe les dossiers (À compléter / Bronze / Argent / Or)', () => {
    const src = read('src/shared/partnerDossier.ts');
    expect(src).toContain('classifyDossier');
    expect(src).toContain("'INCOMPLETE'");
    expect(src).toContain('rccmLooksPlausible');
  });
  it('le serveur recalcule la classification, détecte les doublons et enregistre les marques du Fondateur', () => {
    const src = read('server/partner/partnerRoutes.ts');
    expect(src).toContain('classifyDossier');
    expect(src).toContain('duplicateOf');
    expect(src).toContain('/api/admin/partner/verify');
    expect(src).toContain('gpsVerified');
  });
  it('le formulaire propose GPS, RCCM et pièces multiples', () => {
    const src = read('src/components/Partner/PartnerSpaceView.tsx');
    expect(src).toContain('navigator.geolocation');
    expect(src).toContain('DOSSIER_DOCS');
    expect(src).toContain('rccmNumber');
  });
  it('le tableau Fondateur affiche le classement, filtre et se rafraîchit seul', () => {
    const src = read('src/components/founder/PartnerApplicationsCenter.tsx');
    expect(src).toContain('partner-tier-filter');
    expect(src).toContain('setInterval');
    expect(src).toContain('/api/admin/partner/verify');
  });
});

describe('Guide « Comment vérifier le RCCM » (Fondateur)', () => {
  it('panneau pliable avec liens officiels et boutons copier', () => {
    const src = read('src/components/founder/PartnerApplicationsCenter.tsx');
    expect(src).toContain('partner-verify-guide');
    expect(src).toContain('cepici.gouv.ci');
    expect(src).toContain('navigator.clipboard');
  });
});

describe('Fonds d\'écran réservés au Fondateur', () => {
  it('retirés de la boutique, de l\'achat et de l\'équipement citoyen', () => {
    const srv = read('server.ts') + read('server/style/styleShop.ts');
    expect(srv).toContain("filter(i => i.kind !== 'wallpaper')");
    expect(srv).toContain('/api/founder/wallpaper');
    expect(read('src/components/profile/StyleShopModal.tsx')).toContain('PUBLIC_STYLE_KINDS');
  });
  it('appliqués seulement si Fondateur, choisis dans Paramètres', () => {
    expect(read('src/App.tsx')).toContain('(!isGuest && isSuperFounder)');
    expect(read('src/components/Views/SettingsView.tsx')).toContain('founder-wallpaper');
  });
});

describe('Compte Fondateur indestructible', () => {
  it('serveur : suppression refusée partout, bouton remplacé par un cadenas', () => {
    const srv = read('server.ts') + read('server/account/accountTrash.ts');
    expect(srv).toContain('isSupremeFounderUid(targetUid)');
    expect(srv).toContain('Le compte Fondateur ne peut pas être mis en corbeille ni supprimé.');
    const pv = read('src/components/Views/ProfileView.tsx');
    expect(pv).toContain('founder-delete-blocked');
    expect(pv).toContain('founderAccountProtected');
  });
});

describe('Badge de confiance client + modification du dossier', () => {
  it('le serveur limite la modification dans le temps et expose le badge', () => {
    const src = read('server/partner/partnerRoutes.ts');
    expect(src).toContain('PARTNER_EDIT_WINDOW_HOURS');
    expect(src).toContain('/api/partner/application');
    expect(src).toContain('dossierTier');
  });
  it('le client voit le badge, le candidat peut modifier avant la fin du délai', () => {
    expect(read('src/components/Views/ServicesView.tsx')).toContain('PartnerTierBadge');
    expect(read('src/components/Partner/PartnerSpaceView.tsx')).toContain('partner-edit-application');
    expect(read('src/components/shared/PartnerTierBadge.tsx')).toContain('partner-tier-badge');
  });
});
describe('Raphaël : plus de réponses hors ligne rejouées', () => {
  it('les réponses locales ne sont gardées que si le téléphone est hors ligne', () => {
    const src = read('src/components/Views/CopilotView.tsx');
    expect(src).toContain('navigator.onLine === false');
    expect(src).toContain('keepCached');
  });
});

describe('Délai de modification du dossier réglable par le Fondateur', () => {
  it('réglage serveur + sélecteur dans le tableau Fondateur', () => {
    const src = read('server/partner/partnerRoutes.ts');
    expect(src).toContain('/api/admin/partner/settings');
    expect(src).toContain('readEditWindowHours');
    expect(read('src/components/founder/PartnerApplicationsCenter.tsx')).toContain('partner-edit-window');
  });
});

describe('Trois fonctions branchées, cachées par défaut (interrupteurs Fondateur)', () => {
  it('modules déclarés Masqués par défaut', () => {
    const src = read('src/config/defaultModules.ts');
    for (const id of ['outage_radar_card', 'report_scam_hint', 'partner_reputation']) {
      const i = src.indexOf(`id: '${id}'`);
      expect(i).toBeGreaterThan(0);
      expect(src.slice(i, i + 700)).toContain("status: 'HIDDEN'");
    }
    expect(read('src/components/Views/ProfileView.tsx')).toContain("'outage_radar_card', 'report_scam_hint', 'partner_reputation'");
  });
  it('radar des coupures : lecture serveur protégée par le module + carte sur l\'accueil', () => {
    expect(read('server/outage/outageRoutes.ts')).toContain('/api/outage/status');
    expect(read('server.ts')).toContain('"outage_radar_card", "Radar des coupures"');
    expect(read('src/components/Views/HomeView.tsx')).toContain("isModuleVisible('outage_radar_card')");
  });
  it('alerte anti-arnaque dans le signalement, analyse locale', () => {
    const src = read('src/components/Views/ReportView.tsx');
    expect(src).toContain("report_scam_hint");
    expect(src).toContain('analyzeScamInput');
  });
  it('réputation évolutive côté client', () => {
    expect(read('src/shared/partnerDossier.ts')).toContain('computeReputation');
    expect(read('src/components/Views/ServicesView.tsx')).toContain("isModuleVisible('partner_reputation')");
  });
});

describe('Test de bout en bout prestataire (Fondateur, simulation)', () => {
  it('affiché seulement au Fondateur, sans écriture en base', () => {
    const view = read('src/components/Partner/PartnerSpaceView.tsx');
    expect(view).toContain('showE2E && <PartnerE2ETest />');
    expect(view).toContain('FounderSandboxService.isFounder');
    const e2e = read('src/components/Partner/PartnerE2ETest.tsx');
    expect(e2e).toContain('partner-e2e-test');
    expect(e2e).toContain('PARTNER_JOB_TRANSITIONS');
    expect(e2e).not.toContain('fetch(');
    expect(e2e).not.toContain('setDoc');
  });
});

describe('Règles Firestore : le prestataire ne peut pas se donner son propre badge', () => {
  it('dossierTier et cancellationRate sont protégés', () => {
    const rules = read('firestore.rules');
    expect(rules).toContain("'cancellationRate', 'dossierTier'");
  });
});

describe('Bac à sable prestataire, reprise vidéo après Agrandir, barre de date Expirées', () => {
  it('interrupteur de test sur la page prestataires, comme Sentinelles', () => {
    expect(read('src/components/founder/FounderTestSwitch.tsx')).toContain("'partner'");
    const v = read('src/components/Partner/PartnerSpaceView.tsx');
    expect(v).toContain('partner-sandbox-switch');
    expect(v).toContain('<FounderTestSwitch page="partner"');
  });
  it('le fil reprend la lecture à la position atteinte dans l\'agrandissement', () => {
    expect(read('src/components/shared/MediaZoomViewer.tsx')).toContain('afrisos:zoom-closed');
    expect(read('src/components/shared/FeedCard.tsx')).toContain('afrisos:zoom-closed');
  });
  it('la barre de date des Expirées se place sous l\'en-tête, zone sûre comprise', () => {
    expect(read('src/components/Views/ExpiredView.tsx')).toContain("calc(68px + var(--safe-top, 0px))");
  });
});

describe('Candidatures prestataires : onglet dédié + notifications temps réel', () => {
  it('onglet Fondateur avec compteur rouge, plus de section enfouie en bas de page', () => {
    const src = read('src/components/founder/FounderServicesCenter.tsx');
    expect(src).toContain('founder-partner-applications-tab');
    expect(src).toContain("activeSubTab === 'partners' && <PartnerApplicationsCenter />");
    expect(src).toContain('usePendingPartnerApplications');
  });
  it('le Fondateur et le candidat sont notifiés à l\'envoi du dossier', () => {
    const src = read('server/partner/partnerRoutes.ts');
    expect(src).toContain('Nouvelle candidature prestataire');
    expect(src).toContain('Candidature reçue');
  });
  it('les prestataires actifs de la catégorie sont notifiés d\'une nouvelle demande client', () => {
    expect(read('server/partner/partnerChoice.ts')).toContain('partner_new_request');
  });
  it('le bouton bac à sable est dans l\'en-tête de la page prestataires', () => {
    expect(read('src/components/Partner/PartnerSpaceView.tsx')).toContain('rightAction={isFounderUser');
  });
});

describe('Simulation prestataire : envoi contrôlé + délai affiché', () => {
  it('refuse un dossier incomplet et affiche le délai sur la page d\'attente', () => {
    const src = read('src/utils/partnerSimulation.ts');
    expect(src).toContain('classifyDossier');
    expect(src).toContain("Ajoutez votre pièce d'identité (recto) et un selfie");
    expect(src).toContain('editableUntil: new Date(submittedAt');
    expect(src).toContain("return { success: true, application: rest }");
  });
});

describe('Proximité des demandes de service', () => {
  it('filtre et trie les demandes par distance, et ne notifie que les prestataires dont la zone couvre le client', () => {
    expect(read('server/partner/partnerRoutes.ts')).toContain('proximity(partner.data.location, r.location)');
    expect(read('server/partner/partnerRoutes.ts')).toContain('.filter(x => x.px.inRange)');
    expect(read('server/partner/partnerChoice.ts')).toContain('proximity(d.location, request.location)');
    expect(read('src/shared/partnerMatching.ts')).toContain('inRange: d <= partnerRadiusKm');
  });
});

describe('Choix du client + contacts après acceptation', () => {
  it('envoie le prestataire choisi et la vraie position, et ne montre les numéros qu\'après acceptation', () => {
    const view = read('src/components/Views/ServicesView.tsx');
    expect(view).not.toContain('lat: useGpsLocation ? 5.30966');
    expect(view).not.toContain('preferredPartnerId');
    expect(view).toContain('partner-whatsapp');
    const routes = read('server/partner/partnerRoutes.ts');
    expect(routes).not.toContain('preferredUntil');
    expect(routes).toContain('partnerPhone: partnerPhoneForClient');
    expect(routes).toContain('clientPhone: ["ACCEPTED", "EN_ROUTE", "ARRIVED", "IN_PROGRESS"]');
    expect(read('server/partner/partnerChoice.ts')).toContain('proximity(d.location, request.location)');
    expect(read('src/components/shared/PartnerProfileCard.tsx')).toContain('partner-contact-note');
  });
});

describe('Services : modèle VTC (tous les proches reçoivent, le premier accepte)', () => {
  it("n'a plus de choix par carte, met en avant les offres payantes, garde les scores", () => {
    const view = read('src/components/Views/ServicesView.tsx');
    expect(view).not.toContain('Sélectionner ce partenaire');
    expect(view).toContain('send-to-nearby');
    expect(view).toContain('partner-recommended');
    expect(view).toContain('acceptedMatch');
    expect(view).toContain('Trust Score');
  });
});

describe('Choix payant du prestataire (jetons) + messagerie + mode client', () => {
  it('prix sur base 5 F le jeton (100 / 200 / 300), sans prix barré, délais 10 / 3 min', async () => {
    const m = await import('../shared/partnerChoice');
    const d = m.DEFAULT_CHOICE_SETTINGS;
    expect(d.enabled).toBe(false);
    expect([d.prices.NEW.tokens, d.prices.RELIABLE.tokens, d.prices.EXCELLENT.tokens]).toEqual([100, 200, 300]);
    expect([d.prices.NEW.crossedTokens, d.prices.RELIABLE.crossedTokens, d.prices.EXCELLENT.crossedTokens]).toEqual([0, 0, 0]);
    expect(m.choiceWindowMs('NORMAL', d)).toBe(10 * 60 * 1000);
    expect(m.choiceWindowMs('CRITICAL', d)).toBe(3 * 60 * 1000);
    expect(m.choicePriceFor('VERY_RELIABLE', d).tokens).toBe(200);
    expect(m.choiceSecondsLeft(new Date(Date.now() - 5000).toISOString())).toBe(0);
  });
  it('le serveur débite les jetons, ne rend rien, limite la messagerie aux deux participants et cache le choix aux autres', () => {
    const srv = read('server/partner/partnerChoice.ts');
    expect(srv).toContain('INSUFFICIENT_TOKENS');
    expect(srv).toContain('tx.set(reqRef, full)');
    expect(srv).toContain('partner_choice');
    expect(srv).not.toMatch(/refund|rembours[ée]s? automatiquement/i);
    expect(srv).toContain('Messagerie non disponible pour cette demande');
    expect(srv).toContain('/api/services/choice/refuse');
    expect(read('server/partner/partnerRoutes.ts')).toContain('r.choiceStatus === "PENDING"');
    expect(read('server.ts')).toContain('applyChoiceAndCreate');
  });
  it('l\'option est cachée par défaut et réglable par le Fondateur', () => {
    expect(read('src/config/defaultModules.ts')).toContain("id: 'partner_choice'");
    expect(read('src/components/founder/FounderServicesCenter.tsx')).toContain('PartnerChoiceSettingsPanel');
    expect(read('src/components/Views/ServicesView.tsx')).toContain("isModuleVisible('partner_choice')");
  });
  it('le client voit Suivi + Messagerie et le Fondateur a un mode client de test', () => {
    expect(read('src/components/Services/ChoiceTrackingPanel.tsx')).toContain('track-tab-');
    expect(read('src/components/Services/ClientChoiceSimulation.tsx')).toContain('sim-accept');
    expect(read('src/components/Views/ServicesView.tsx')).toContain('client-sim-switch-header');
    expect(read('src/components/Partner/PartnerSpaceView.tsx')).toContain('refuse-choice');
  });
});

describe('Règles du prestataire + suivi Fondateur du choix payant', () => {
  it('affiche les règles à l\'inscription et prévient le Fondateur à chaque choix payé', () => {
    expect(read('src/components/Partner/PartnerSpaceView.tsx')).toContain('partner-rules');
    expect(read('src/shared/partnerChoice.ts')).toContain('en dehors de l\\\'application est interdit');
    expect(read('server/partner/partnerChoice.ts')).toContain('partner_choice_paid');
  });
});

describe('Mode client : envoi gratuit à tous les prestataires proches', () => {
  it('propose l\'envoi gratuit à tous, puis l\'acceptation avec numéro et messagerie', () => {
    const sim = read('src/components/Services/ClientChoiceSimulation.tsx');
    expect(sim).toContain('sim-send-all');
    expect(sim).toContain('sim-open-accept');
    expect(read('src/components/Services/ChoiceTrackingPanel.tsx')).toContain('(chosen || accepted)');
  });
});

describe('Annuaire de la Métropole (Fondateur) + page Explorer', () => {
  it('le Fondateur gère les fiches, le public ne lit que les actives, Explorer n\'affiche plus de faux numéros', async () => {
    const dir = await import('../shared/directory');
    expect(dir.sanitizeDirectoryInput({ category: 'pharmacie', name: 'Pharmacie Test', cityId: 'cocody', phone: '+225 27 22 00 12' }).ok).toBe(true);
    expect(dir.sanitizeDirectoryInput({ category: 'inconnu', name: 'X', cityId: 'cocody' }).ok).toBe(false);
    expect(dir.sanitizeDirectoryInput({ category: 'pharmacie', name: 'Ph', cityId: 'cocody', phone: '12' }).ok).toBe(false);
    expect(dir.isOnDutyNow({ onDuty: true, dutyUntil: '2000-01-01' }, '2026-11-18')).toBe(false);
    expect(dir.isOnDutyNow({ onDuty: true, dutyUntil: '' }, '2026-11-18')).toBe(true);
    const routes = read('server/directory/directoryRoutes.ts');
    expect(routes).toContain('e.active !== false');
    expect(routes.match(/verifyFounderAuth/g)!.length).toBeGreaterThanOrEqual(4);
    const explore = read('src/components/Views/ExploreView.tsx');
    expect(explore).not.toContain('+225 07 00 00 11');
    expect(explore).not.toContain('+225 01 02 03 04');
    expect(explore).toContain('/api/directory?cityId=');
    expect(explore).toContain('services-empty');
    expect(read('src/components/founder/FounderServicesCenter.tsx')).toContain('DirectoryManager');
    expect(read('server.ts')).toContain('directoryEntries');
  });
});

describe('Annuaire : import en lot et rappel Fondateur', () => {
  const fs = require('fs');
  const mgr = fs.readFileSync('src/components/founder/DirectoryManager.tsx', 'utf8');
  const routes = fs.readFileSync('server/directory/directoryRoutes.ts', 'utf8');
  it('rappel et import sont dans le tableau Fondateur uniquement', () => {
    expect(mgr).toContain('duty-reminder');
    expect(mgr).toContain('bulk-panel');
    expect(routes).toContain('/api/admin/directory/bulk');
    const explore = fs.readFileSync('src/components/Views/ExploreView.tsx', 'utf8');
    expect(explore).not.toContain('dutyReminder');
  });
  it('import protégé Fondateur et limité à 100 lignes', () => {
    const i = routes.indexOf('/api/admin/directory/bulk');
    expect(routes.slice(i, i + 400)).toContain('verifyFounderAuth');
    expect(routes).toContain('slice(0, 100)');
  });
});

describe('En-têtes uniformes', () => {
  const fs = require('fs');
  const rd = (p: string) => fs.readFileSync(p, 'utf8');
  it('la largeur de l\'en-tête suit la marge réelle de l\'écran', () => {
    expect(rd('src/components/Navigation/ViewScrollContainer.tsx')).toContain('--page-pad');
    const h = rd('src/components/Navigation/PageHeader.tsx');
    expect(h).toContain('var(--page-pad, 0px)');
    expect(h).toContain('min-h-[44px]');
  });
  it('tous les écrans passent par l\'en-tête commun et ont une icône', () => {
    expect(rd('src/components/Views/ExpiredView.tsx')).toContain('<PageHeader');
    for (const f of ['UpdatesView', 'AnnouncementDetailView', 'MyPublicationsView']) expect(rd(`src/components/Views/${f}.tsx`)).toMatch(/icon=\{/);
  });
  it('onglets Fondateur : retour à la ligne, plus de bouton hors écran', () => {
    const s = rd('src/components/founder/FounderServicesCenter.tsx');
    expect(s).toContain('flex flex-wrap items-center gap-2 bg-[#000000]');
  });
});

describe('Radar des coupures : listes, position, panneau Fondateur', () => {
  const fs = require('fs');
  const rd = (p: string) => fs.readFileSync(p, 'utf8');
  it('formulaire par listes + position', () => {
    const c = rd('src/components/shared/OutageRadarCard.tsx');
    expect(c).toContain('outage-commune');
    expect(c).toContain('outage-district');
    expect(c).toContain('outage-use-position');
  });
  it('serveur : module fermé = pas de signalement, zones normalisées, routes Fondateur', () => {
    const s = rd('server/outage/outageRoutes.ts');
    const i = s.indexOf('app.post("/api/outage/report"');
    expect(s.slice(i, i + 1200)).toContain('assertModuleOperationalForCitizen');
    expect(s).toContain('canonicalZone(');
    expect(s).toContain('/api/admin/outage/delete');
    expect(rd('src/components/founder/ModerationCenter.tsx')).toContain('OutageAdminPanel');
  });
  it('pop-ups : croix à droite et retour au menu latéral', () => {
    expect(rd('src/components/Navigation/PopupHeader.tsx')).toContain('popup-close');
    const app = rd('src/App.tsx');
    expect(app).toContain('monetizationFromDrawerRef');
    expect(app).toContain('setIsDailySummaryOpen(false); setIsDrawerOpen(true)');
    for (const f of ['modals/DailySummaryModal', 'SubscriptionPlansModal']) expect(rd(`src/components/${f}.tsx`)).toContain('<PopupHeader');
  });
});

describe('Alerte automatique de coupure dans le fil (serveur)', () => {
  const fs = require('fs');
  const s = fs.readFileSync('server/outage/outageRoutes.ts', 'utf8');
  it('désactivée par défaut, 2 personnes minimum, sans doublon', () => {
    const i = s.indexOf('outageFeedSettings');
    const seg = s.slice(i, i + 2500);
    expect(seg).toContain('enabled === true');
    expect(seg).toContain('reporters.size >= 2');
    expect(seg).toContain('.create(');
    expect(seg).toContain('commentsDisabled: true');
    expect(seg).toContain('validUntil');
  });
  it('le Fondateur peut activer et supprimer (alerte comprise)', () => {
    expect(s).toContain('/api/admin/outage/settings');
    expect(fs.readFileSync('src/components/founder/OutageAdminPanel.tsx', 'utf8')).toContain('outage-feed-toggle');
  });
});

describe('Aide contextuelle uniforme (bulle / pop-up centré)', () => {
  const fs = require('fs');
  const rd = (p: string) => fs.readFileSync(p, 'utf8');
  it('composant commun avec flèche et couleurs du thème', () => {
    const c = rd('src/components/ui/InfoBubble.tsx');
    expect(c).toContain('InfoDialog');
    expect(c).toContain('InfoRow');
    expect(c).toContain('var(--card)');
    expect(c).toContain('var(--gold)');
    expect(c).not.toMatch(/bg-black(?!\/)/);
  });
  it.each([
    'src/components/shared/MissionsPanel.tsx',
    'src/components/SecurityPackModal.tsx',
    'src/components/Views/IntelligenceView.tsx',
    'src/components/Views/HelpSupportView.tsx',
    'src/components/Views/ScamReportView.tsx',
    'src/components/Views/SettingsView.tsx',
    'src/components/Wallet/CosmeticTokenSatchelModal.tsx',
    'src/components/TokenTermsNotice.tsx',
    'src/components/founder/PartnerApplicationsCenter.tsx',
    'src/components/founder/PartnerChoiceSettingsPanel.tsx',
  ])('%s utilise la bulle', (f) => {
    expect(rd(f)).toMatch(/InfoBubble|InfoRow|InfoDialog/);
  });
  it('plus de dépliants « Comment ça marche » dans la page', () => {
    expect(rd('src/components/SecurityPackModal.tsx')).not.toContain('<details');
    expect(rd('src/components/shared/MissionsPanel.tsx')).not.toContain('setShowHelp');
    expect(rd('src/components/TokenTermsNotice.tsx')).not.toContain('setOpen');
  });
});

describe('Missions : notice « comment faire » au toucher', () => {
  const fs = require('fs');
  const rd = (p: string) => fs.readFileSync(p, 'utf8');
  it('chaque mission du catalogue a un guide précis', () => {
    const ids = [...rd('server/gamification/missions.ts').matchAll(/\{ id: "([a-z]_[a-z0-9]+)"/g)].map((m: any) => m[1]);
    expect(ids.length).toBeGreaterThan(10);
    const g = rd('src/shared/missionGuide.ts');
    for (const id of ids) {
      const known = /^d_vote|^d_chat|^d_summary$|^d_safety$|^d_recv1$|^l_recv|^g_recv|^l_val50$|^l_days7$|^g_days30$/.test(id);
      expect(known, id).toBe(true);
    }
    expect(g).toContain('missionGuide');
    expect(rd('src/components/shared/MissionsPanel.tsx')).toContain('InfoAnchor');
  });
});

describe('Bouton « Continuer avec mon numéro » lisible dans les deux thèmes', () => {
  const fs = require('fs');
  it('couleurs explicites clair/sombre et règle CSS limitée aux boutons à teinte pleine', () => {
    for (const f of ['src/components/AuthRequiredModal.tsx', 'src/components/OnboardingScreen.tsx']) {
      const s = fs.readFileSync(f, 'utf8');
      expect(s).toContain('light:text-[#065F46]');
      expect(s).not.toContain('bg-emerald-50 dark:bg-emerald-950/40');
    }
    const css = fs.readFileSync('src/index.css', 'utf8');
    expect(css).not.toContain('.light button[class*="bg-emerald-"],');
    expect(css).toContain('.light button[class*="bg-emerald-600"]:not([class*="bg-emerald-600/"])');
  });
});

describe('Bulles d\'aide : ouverture directe, sans saut', () => {
  const src = readFileSync(resolve(__dirname, '../components/ui/InfoBubble.tsx'), 'utf-8');
  it('mesure avec la vraie largeur et n\'utilise plus de recalcul différé', () => {
    expect(src).toContain('const width = typeof window');
    expect(src).not.toContain('setTimeout(compute');
  });
  it('en haut, la bulle est ancrée par le bas (indépendante de sa hauteur) et reste cachée avant d\'être placée', () => {
    expect(src).toContain('bottom: vh - r.top + GAP');
    expect(src).toContain("visibility: pos ? 'visible' : 'hidden'");
  });
});
