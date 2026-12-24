import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isEntitlementActive } from '../utils/entitlementStatus';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

describe('Droit daté actif', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  it('actif seulement si la date de fin est dans le futur', () => {
    expect(isEntitlementActive({ expiresAt: '2026-12-07T12:00:00Z' }, now)).toBe(true);
    expect(isEntitlementActive({ expiresAt: '2026-12-06T11:59:59Z' }, now)).toBe(false);
    expect(isEntitlementActive({}, now)).toBe(false);
    expect(isEntitlementActive(null, now)).toBe(false);
  });
});

describe('Trajet : « Tu es arrivé(e) ? »', () => {
  const v = read('src/components/Views/TripProtectionView.tsx');
  it('demande confirmation près de la destination (100 m, deux relevés) sans fermer le trajet tout seul', () => {
    expect(v).toContain('nearDestReadings >= 2');
    expect(v).toContain('dist <= 100');
    expect(v).toContain('data-testid="arrival-prompt"');
    // la fermeture « Arrivé » ne part que du bouton de confirmation
    expect(v).toContain("onClick={() => handleStopLiveTracking('ARRIVED')} className=\"flex-1 min-h-[44px]");
    expect(v).toContain('Pas encore');
  });
  it('ne redemande pas en boucle (10 minutes de pause)', () => {
    expect(v).toContain('arrivalSnoozeUntilRef.current = Date.now() + 10 * 60_000');
  });
});

describe('Bandeau « Pass actif »', () => {
  it('Pass Trajet : affiché seulement si le droit est actif, avec ce que le serveur fait vraiment', () => {
    const v = read('src/components/Views/TripProtectionView.tsx');
    expect(v).toContain("useEntitlement('tripPass')");
    expect(v).toContain('{tripPass.active && (');
    expect(v).toContain('une seule fois');
  });
  it('Pack Aînés : affiché côté famille seulement si le droit est actif', () => {
    const v = read('src/components/Views/FamilyDashboardView.tsx');
    expect(v).toContain("useEntitlement('aines')");
    expect(v).toContain('{ainesPass.active && (');
  });
  it('les proches sont cochés « prévenir à l\'arrivée » par défaut', () => {
    expect(read('src/components/Family/FamilyTripShare.tsx')).toContain('const [arrival, setArrival] = useState(true);');
  });
});

describe('Bandeau léger avec couronne', () => {
  it('une ligne, couronne dorée, date de fin courte', () => {
    const b = read('src/components/common/ActivePassBanner.tsx');
    expect(b).toContain("import { Crown } from 'lucide-react'");
    expect(b).toContain('48 * 3600_000');
  });
  it('plans payants (Chauffeur Premium, Pro, Ultra) : bandeau dans Intelligence, seulement si le plan est actif', () => {
    const v = read('src/components/Views/IntelligenceView.tsx');
    expect(v).toContain('data-testid="plan-active-banner"');
    expect(v).toContain("effectivePlanId !== 'FREE' && (isSimulated || planIsActive)");
  });
});
