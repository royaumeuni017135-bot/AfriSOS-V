import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { cleanExtraSectors, MAX_EXTRA_SECTORS } from '../shared/businessSectors';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Catégories Entreprise : plusieurs secteurs + « Autre » à valider', () => {
  it('cleanExtraSectors : valeurs connues, sans doublon, sans le principal, 4 max', () => {
    expect(cleanExtraSectors(['VTC', 'VTC', 'Taxi', 'Pirate', 42, 'Transport'], 'Transport')).toEqual(['VTC', 'Taxi']);
    expect(cleanExtraSectors('Taxi', 'Transport')).toEqual([]);
    expect(cleanExtraSectors(undefined, 'Transport')).toEqual([]);
    expect(cleanExtraSectors(['VTC', 'Taxi', 'Livraison', 'Logistique', 'Autre', 'BTP'], 'Transport')).toHaveLength(MAX_EXTRA_SECTORS);
    expect(cleanExtraSectors(['Autre'], 'Transport')).toEqual(['Autre']);
  });
  it('le serveur crée et modifie les secteurs supplémentaires, le nom « Autre » passe en « pending »', () => {
    const c = read('server/pro/proBusiness.ts');
    expect(c).toContain('cleanExtraSectors(req.body?.extraSectors');
    expect(c).toContain('sectorLabelStatus: sectorLabelCheck.value ? "pending" : null');
    const u = read('server/pro/fleetRoutes.ts');
    expect(u).toContain('updates.sectorLabelStatus = "pending"');
    expect(u).toContain('sectorLabelStatus = sectorDecision');
    expect(u).toContain('Un chauffeur indépendant n\'a qu\'un seul secteur.');
  });
  it('le Fondateur peut valider ou refuser l’activité « Autre », et l’aide « ? » existe', () => {
    const f = read('src/components/founder/BusinessCenter.tsx');
    expect(f).toContain("handleSectorDecision(biz, 'approved')");
    expect(f).toContain("handleSectorDecision(biz, 'rejected')");
    const p = read('src/components/pro/SectorMultiPicker.tsx');
    expect(p).toContain('<InfoBubble variant="icon"');
    expect(read('src/components/pro/ProModals.tsx')).toContain('<SectorMultiPicker');
    expect(read('src/components/pro/ProSettings.tsx')).toContain('<SectorMultiPicker');
  });
});
