import { describe, it, expect } from 'vitest';
import fs from 'fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Signalement refusé : jamais de faux succès', () => {
  const q = read('src/services/MediaJobQueue.ts');
  it('le message « publié avec succès » n\'est envoyé que si l\'enregistrement est confirmé', () => {
    const i = q.indexOf('if (confirmedPublished) {');
    expect(i).toBeGreaterThan(-1);
    const after = q.slice(i, i + 400);
    expect(after).toContain('Signalement publié');
    // aucune autre notification de succès hors de ce bloc
    expect(q.split('Signalement publié :').length - 1).toBe(1);
  });
  it('un refus du serveur met la tâche en échec avec un message clair et retire la copie locale', () => {
    expect(q).toContain('syncRes.denied');
    expect(q).toContain('IncidentRepository.discardRefused');
    expect(q).toContain("job.state = 'échec'");
  });
  it('le dépôt renvoie le message d\'explication et libère le délai anti-spam', () => {
    const r = read('src/repositories/IncidentRepository.ts');
    expect(r).toContain('denied: true, deniedMessage');
    expect(r).toContain('static discardRefused');
    expect(r).toContain('lastIncidentCreationTimes.delete(uid)');
  });
});

describe('Zone fermée et badges : ton bienveillant, aucune pression à signaler', () => {
  it('le message de zone fermée est doux', () => {
    const v = read('src/components/Views/ReportView.tsx');
    expect(v).toContain('pas encore disponible dans cette zone');
    expect(v).not.toContain('Zone actuellement indisponible');
  });
  it('aucun badge n\'invite à publier des signalements', () => {
    const b = read('src/shared/badges.ts');
    expect(b).not.toMatch(/actionText: 'Publier \d+ (premier )?signalement/);
    expect(b).toContain('Ne signale que ce qui est réel');
  });
});

describe('Carte de bienvenue : module caché, après l\'âge, aucune demande de signaler', () => {
  const card = read('src/components/WelcomeSetupCard.tsx');
  it('le module est actif par défaut (le Fondateur peut toujours le désactiver)', () => {
    const m = read('src/config/defaultModules.ts');
    const i = m.indexOf("id: 'welcome_setup'");
    expect(i).toBeGreaterThan(-1);
    const block = m.slice(i, i + 900);
    expect(block).toContain("status: 'ACTIVE'");
    expect(block).toContain('isCitizenVisible: true');
  });
  it('attend la confirmation de l\'âge (vérifiée côté serveur) et ne s\'affiche qu\'une fois', () => {
    expect(card).toContain('/api/age/status');
    expect(card).toContain('if (!d.confirmed) return');
    expect(card).toContain('d.welcomePending');
    expect(card).toContain('/api/profile/welcome-done');
  });
  it('ne s\'adresse jamais à un invité ni au Fondateur (hors aperçu)', () => {
    expect(card).toContain('isGuest');
    expect(card).toContain('isFounder');
    expect(card).toContain("welcome') === 'preview'");
  });
  it('ne pousse jamais à faire un signalement', () => {
    const visibleText = card.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(visibleText).not.toMatch(/premier signalement|fais un signalement|signale(?:r)? maintenant/i);
  });
  it('passe après l\'écran d\'âge dans l\'application et reste au-dessous de lui', () => {
    const app = read('src/App.tsx');
    expect(app.indexOf('<AgeGate')).toBeLessThan(app.indexOf('<WelcomeSetupCard'));
    expect(card).toContain('z-[9500]');
    expect(read('src/components/AgeGate.tsx')).toContain('z-[10000]');
  });
});

describe('Quartier enregistré et visible par le Fondateur', () => {
  const server = read('server/account/accountRoutes.ts');
  it('la route d\'enregistrement exige une connexion et vérifie la zone', () => {
    const i = server.indexOf('app.post("/api/profile/home-zone"');
    expect(i).toBeGreaterThan(-1);
    const block = server.slice(i, i + 1400);
    expect(block).toContain('authenticateFirebaseRequest');
    expect(block).toContain('Zone inconnue');
    expect(block).toContain('consumeFirestoreRateLimit');
  });
  it('le dossier fondateur montre quartier et notifications', () => {
    expect(read('server/admin/userDossier.ts')).toContain('push_tokens');
    const ui = read('src/components/founder/UserDossierModal.tsx');
    expect(ui).toContain('Quartier choisi');
    expect(ui).toContain('Notifications');
  });
});

describe('Allègement du logo', () => {
  it('le logo affiché au démarrage est la version légère et le service worker ne précharge plus les gros fichiers', () => {
    expect(read('src/components/branding/AfriSOSLogo.tsx')).toContain('afrisos-symbol-dark-384.png');
    const sw = read('public/sw.js');
    expect(sw).toContain('afrisos-symbol-dark-384.png');
    expect(sw).not.toContain("'/branding/afrisos-logo.svg'");
    expect(sw).not.toContain("'/branding/afrisos-symbol-dark.png'");
    expect(fs.statSync('public/branding/afrisos-symbol-dark-384.png').size).toBeLessThan(200 * 1024);
  });
});

describe('Thème clair : plus d\'écrans noirs par erreur', () => {
  const gate = read('src/components/founder/FounderRiddleGate.tsx');
  const lock = read('src/components/founder/FounderReentryLock.tsx');
  const card = read('src/components/WelcomeSetupCard.tsx');
  it('la page d\'énigme et le code à 8 caractères ont un fond clair en thème clair', () => {
    expect(gate).toContain('from-[#FFFDF7]');
    expect(gate).toContain('dark:from-[#0B0B10]');
    expect(gate).not.toMatch(/className="fixed inset-0 z-\[500\] overflow-y-auto bg-gradient-to-b from-\[#0B0B10\]/);
    expect(gate).toContain('bg-white dark:bg-[#14110A]');
  });
  it('« Retour au Trône » (code Fondateur) suit le thème', () => {
    expect(lock).toContain('bg-[#FFFDF7]');
    expect(lock).toContain('dark:bg-[#030509]');
    expect(lock).toContain('bg-white dark:bg-[#0B0F18]');
  });
  it('la carte de bienvenue suit le thème', () => {
    expect(card).toContain('bg-white dark:bg-[#0B1020]');
    expect(card).toContain('text-gray-900 dark:text-white');
  });
  it('le bouton notifications demande l\'autorisation tout de suite et répond toujours quelque chose', () => {
    expect(card).toContain('await Notification.requestPermission()');
    expect(card).toContain("Notification.permission === 'denied'");
    expect(card).toContain('[Délai]');
    expect(card).toContain("busy ? 'En cours…'");
  });
});

describe('Protection des proches (trajet) : module caché, choix explicite, sécurité serveur', () => {
  it('le module est caché par défaut et rattaché au Cercle familial', () => {
    const m = read('src/config/defaultModules.ts');
    const i = m.indexOf("id: 'family_trip_alerts'");
    expect(i).toBeGreaterThan(-1);
    const block = m.slice(i, i + 1200);
    expect(block).toContain("status: 'HIDDEN'");
    expect(block).toContain("parentId: 'family'");
    expect(m).toContain("'family_live_tracking', 'family_trip_alerts'");
  });
  it('aucun proche n\'est coché par défaut et l\'arrivée est facultative', () => {
    const c = read('src/components/Family/FamilyTripShare.tsx');
    expect(c).toContain('useState<string[]>([])');
    expect(c).toContain('useState(false)');
    expect(c).toContain('Personne n\'est prévenu sans ton choix');
  });
  it('le trajet n\'est jamais bloqué si l\'envoi échoue, et la personne est informée', () => {
    const v = read('src/components/Views/TripProtectionView.tsx');
    expect(v).toContain('FamilyTripAlertService.start(familyChoice');
    expect(v).toContain('Proches non prévenus');
    expect(v).toContain('FamilyTripAlertService.end(status)');
  });
  it('les routes serveur exigent connexion, e-mail vérifié, module actif et limite d\'usage', () => {
    const s = read('server.ts');
    expect(s).toContain('registerFamilyTripRoutes(app');
    expect(s).toContain('"family_trip_alerts"');
    const r = read('server/family/tripAlerts.ts');
    expect(r).toContain('rejectIfEmailUnverified');
    expect(r).toContain('moduleAllowed');
    expect(r).toContain('family_trip_start');
    expect(r).toContain('routeAlerts === false');
  });
});
