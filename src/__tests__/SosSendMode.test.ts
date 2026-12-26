import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const read = (p: string) => readFileSync(p, 'utf8');

describe('Réglage envoi SMS SOS (auto / manuel)', () => {
  it('par défaut automatique ; stockage protégé', () => {
    const s = read('src/services/SosSendModeService.ts');
    expect(s).toMatch(/=== 'manual' \? 'manual' : 'auto'/);
    expect(s).toMatch(/try \{[\s\S]*localStorage/);
  });
  it('les 3 boutons SMS passent par handleSmsButtonClick avec repli sms:', () => {
    const m = read('src/components/SOSModal.tsx');
    expect((m.match(/handleSmsButtonClick\(/g) || []).length).toBeGreaterThanOrEqual(4);
    expect(m).toMatch(/window\.location\.href = fallbackHref/);
    expect(m).toMatch(/skipSms: getSosSendMode\(\) === 'manual'/);
  });
  it('la roue ouvre une fenêtre avec notices « ? »', () => {
    const c = read('src/components/SosSendModeSettings.tsx');
    expect(c).toMatch(/role="dialog"/);
    expect(c).toMatch(/HelpCircle/);
  });
  it('serveur : route sécurisée par proche vérifié, garde SMS, plafonds, repli', () => {
    const s = read('server.ts') + read('server/sos/sosSmsAlertRoutes.ts');
    const i = s.indexOf('app.post("/api/sos/send-contact-sms"');
    expect(i).toBeGreaterThan(0);
    const r = s.slice(i, i + 9000);
    expect(r).toMatch(/authenticateFirebaseRequest/);
    expect(r).toMatch(/status !== "VERIFIED"/);
    expect(r).toMatch(/smsBlockedReason/);
    expect(r).toMatch(/DAILY_LIMIT_REACHED/);
    expect(r).toMatch(/MONTHLY_CEILING_REACHED/);
    expect(r).toMatch(/fallback: true/);
    expect(s).toMatch(/req\.body\?\.skipSms === true/);
  });
});

describe('Réglage SOS : suit le compte', () => {
  it('synchronisé avec les réglages du compte (cloud) et restauré sur un autre téléphone', () => {
    const st = read('src/utils/storage.ts');
    expect(st).toMatch(/sosSendMode: getSosSendMode\(\)/);
    expect(st).toMatch(/effectivePrefs\.sosSendMode === 'auto'[\s\S]{0,120}setSosSendMode\(effectivePrefs\.sosSendMode, \{ silent: true \}\)/);
    expect(st).toMatch(/afrisos:sos-send-mode-changed/);
  });
});

describe('SOSModal : règle des hooks (erreur React #310)', () => {
  it('le useState du mode d\'envoi est déclaré avant le return anticipé', () => {
    const m = read('src/components/SOSModal.tsx');
    const hook = m.indexOf('useState<SosSendMode>');
    const early = m.indexOf('if (!isOpen) return null;');
    expect(hook).toBeGreaterThan(0);
    expect(early).toBeGreaterThan(hook);
  });
});

describe('Réglage SOS : fenêtre au premier plan + diagnostic serveur', () => {
  it('la fenêtre du réglage est rendue dans le body, au-dessus de l\'écran SOS (z-[9999])', () => {
    const c = read('src/components/SosSendModeSettings.tsx');
    expect(c).toMatch(/createPortal/);
    expect(c).toMatch(/z-\[10050\]/);
  });
  it('la route indique l\'étape en cas d\'erreur et rend la place réservée si aucun SMS ne part', () => {
    const s = read('server.ts') + read('server/sos/sosSmsAlertRoutes.ts');
    expect(s).toMatch(/Erreur serveur \(étape : \$\{stage\}\)/);
    expect(s).toMatch(/FieldValue\.increment\(-1\)[\s\S]{0,200}smsMonthlyCount: FieldValue\.increment\(-1\)/);
  });
});

describe('Économie de lectures Firestore', () => {
  it('le nettoyage des e-mails publics ne se relance qu\'une fois par semaine et seulement si tout a été lu', () => {
    const s = read('server.ts') + read('server/sos/sosSmsAlertRoutes.ts');
    const i = s.indexOf('async function scrubEmailsFromPublicDocs');
    const blk = s.slice(i, i + 3500);
    expect(blk).toMatch(/serverState"\)\.doc\("emailScrub"\)/);
    expect(blk).toMatch(/7 \* 24 \* 3600 \* 1000/);
    expect(blk).toMatch(/if \(failedCount === 0\)/);
  });
});

describe('Compteur SMS Fondateur et plafonds de test', () => {
  it('le compteur SMS est dans la barre de boutons de l\'en-tête, plus sur le logo', () => {
    const h = read('src/components/founder/FounderHeader.tsx');
    expect(h).toMatch(/<SmsCounterButton inline \/>/);
    const logo = h.slice(h.indexOf('<AfriSOSLogo variant="symbol"'), h.indexOf('<AfriSOSLogo variant="symbol"') + 120);
    expect(logo).not.toMatch(/SmsCounterButton/);
    expect(read('src/components/founder/SmsCounter.tsx')).toMatch(/inline = false/);
  });
  it('le Fondateur n\'est pas bloqué par la limite de 3 SOS/jour pour tester ; le message ne promet pas la réception', () => {
    const s = read('server.ts') + read('server/sos/sosSmsAlertRoutes.ts');
    expect(s).toMatch(/isFounderSender\(authUser\) \? Math\.max\(Number\(effective\.dailySosSmsLimit\) \|\| 0, 30\)/);
    expect(s).toMatch(/SMS remis à l'opérateur/);
  });
});
