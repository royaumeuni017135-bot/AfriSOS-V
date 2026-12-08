import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';

const IDS = ['family', 'family_trip_alerts', 'missing_persons'];

describe('Trajet en famille et Personnes disparues : actifs pour tous', () => {
  it('par défaut : ACTIVE et visibles aux citoyens', () => {
    for (const id of IDS) {
      const m = CANONICAL_DEFAULT_MODULES.find((x) => x.id === id);
      expect(m, id).toBeTruthy();
      expect(m!.status, id).toBe('ACTIVE');
      expect(m!.isCitizenVisible, id).toBe(true);
    }
  });

  it('les offres pass trajet et pack communauté sont actives', () => {
    for (const id of ['offer_pass_trajet', 'offer_pack_communaute']) {
      expect(CANONICAL_DEFAULT_MODULES.find((x) => x.id === id)!.status, id).toBe('ACTIVE');
    }
  });

  it('migration unique avec drapeau activatedV1 (le Fondateur peut les remasquer ensuite)', () => {
    const r = fs.readFileSync('src/repositories/ModuleRegistryRepository.ts', 'utf8');
    expect(r).toContain("['family', 'family_trip_alerts', 'missing_persons', 'offer_pass_trajet', 'offer_pack_communaute']");
    expect(r).toContain('if (cur && cur.activatedV1) return;');
  });
});
