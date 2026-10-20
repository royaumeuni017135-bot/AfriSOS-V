import { ShareLocationService, generateSecureShareId } from '../src/services/ShareLocationService';
import { ShareLocationRepository } from '../src/repositories/ShareLocationRepository';
import { SharedLocation } from '../src/types';

// Mock localStorage for hermetic Node.js execution
const memoryStore: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (key: string) => memoryStore[key] || null,
  setItem: (key: string, val: string) => { memoryStore[key] = val; },
  removeItem: (key: string) => { delete memoryStore[key]; },
  clear: () => { Object.keys(memoryStore).forEach(k => delete memoryStore[k]); }
};

async function runVerification() {
  console.log('=== DÉMARRAGE DE LA VÉRIFICATION PHASE PARTAGE POSITION 2 (A-L) ===\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testId: string, message: string) {
    if (condition) {
      console.log(`✅ [TEST ${testId}] SUCCÈS: ${message}`);
      passed++;
    } else {
      console.error(`❌ [TEST ${testId}] ÉCHEC: ${message}`);
      failed++;
    }
  }

  // -------------------------------------------------------------
  // Test A: shareId différent à chaque création
  // -------------------------------------------------------------
  const id1 = generateSecureShareId();
  const id2 = generateSecureShareId();
  const id3 = generateSecureShareId();
  const allUnique = id1 !== id2 && id2 !== id3 && id1 !== id3;
  assert(allUnique, 'A', `Identifiants tous uniques: ${id1}, ${id2}, ${id3}`);

  // -------------------------------------------------------------
  // Test B: aucun shareId ne contient les coordonnées
  // -------------------------------------------------------------
  const testLat = 5.3599512;
  const testLng = -4.0082645;
  const shareCoords = await ShareLocationService.createShare(
    { lat: testLat, lng: testLng, accuracy: 12, locationAvailable: true },
    'user_owner_123',
    'Amadou'
  );
  const containsCoords = shareCoords.shareId.includes('5.35') || shareCoords.shareId.includes('-4.00');
  assert(!containsCoords, 'B', `Le shareId (${shareCoords.shareId}) ne contient pas les coordonnées (${testLat}, ${testLng})`);

  // -------------------------------------------------------------
  // Test C: position valide acceptée
  // -------------------------------------------------------------
  let validAccepted = false;
  try {
    const validShare = await ShareLocationService.createShare(
      { lat: 14.6937, lng: -17.4441, accuracy: 8.5, locationAvailable: true },
      'user_owner_123',
      'Fatou',
      60
    );
    validAccepted = validShare.status === 'ACTIVE' && validShare.coordinates.lat === 14.6937;
  } catch (e) {
    validAccepted = false;
  }
  assert(validAccepted, 'C', 'Position GPS valide acceptée avec succès');

  // -------------------------------------------------------------
  // Test D: position null ou undefined refusée
  // -------------------------------------------------------------
  let nullRefused = false;
  let undefRefused = false;
  try {
    await ShareLocationService.createShare(null as any, 'user_1');
  } catch {
    nullRefused = true;
  }
  try {
    await ShareLocationService.createShare(undefined as any, 'user_1');
  } catch {
    undefRefused = true;
  }
  assert(nullRefused && undefRefused, 'D', 'Positions null et undefined strictement refusées');

  // -------------------------------------------------------------
  // Test E: coordonnées (0, 0) refusées
  // -------------------------------------------------------------
  let zeroZeroRefused = false;
  try {
    await ShareLocationService.createShare({ lat: 0, lng: 0, accuracy: 10, locationAvailable: true }, 'user_1');
  } catch {
    zeroZeroRefused = true;
  }
  assert(zeroZeroRefused, 'E', 'Coordonnées (0, 0) strictement refusées');

  // -------------------------------------------------------------
  // Test F: coordonnées invalides refusées
  // -------------------------------------------------------------
  let invalidCoordsRefused = true;
  const invalidCases = [
    { lat: NaN, lng: 10, accuracy: 10 },
    { lat: Infinity, lng: 10, accuracy: 10 },
    { lat: 95, lng: 10, accuracy: 10 }, // Hors [-90, 90]
    { lat: 10, lng: 195, accuracy: 10 }, // Hors [-180, 180]
    { lat: 10, lng: 10, accuracy: NaN },
    { lat: 10, lng: 10, accuracy: -5 },
    { lat: 10, lng: 10, accuracy: 10, locationAvailable: false }
  ];
  for (const c of invalidCases) {
    try {
      await ShareLocationService.createShare(c, 'user_1');
      invalidCoordsRefused = false;
    } catch {
      // Attendu
    }
  }
  assert(invalidCoordsRefused, 'F', 'Toutes les variations de coordonnées invalides et locationAvailable: false sont refusées');

  // -------------------------------------------------------------
  // Test G: expiration correctement détectée
  // -------------------------------------------------------------
  const futureShare: SharedLocation = {
    shareId: generateSecureShareId(),
    userId: 'user_1',
    coordinates: { lat: 5.3, lng: -4.0, accuracy: 10 },
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    status: 'ACTIVE'
  };
  const pastShare: SharedLocation = {
    shareId: generateSecureShareId(),
    userId: 'user_1',
    coordinates: { lat: 5.3, lng: -4.0, accuracy: 10 },
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    status: 'ACTIVE'
  };
  await ShareLocationRepository.create(pastShare);
  const fetchedPast = await ShareLocationRepository.getByShareId(pastShare.shareId);

  const isFutureValid = ShareLocationService.isShareValid(futureShare);
  const isPastValid = ShareLocationService.isShareValid(pastShare);
  const pastMarkedExpired = fetchedPast?.status === 'EXPIRED';

  assert(
    isFutureValid && !isPastValid && pastMarkedExpired,
    'G',
    'Expiration correctement détectée et statut automatiquement muté en EXPIRED'
  );

  // -------------------------------------------------------------
  // Test H: partage révoqué correctement
  // -------------------------------------------------------------
  const shareToRevoke = await ShareLocationService.createShare(
    { lat: 5.36, lng: -4.01, accuracy: 15, locationAvailable: true },
    'owner_a',
    'Owner A'
  );
  const revokeResult = await ShareLocationService.revokeShare(shareToRevoke.shareId, 'owner_a');
  const afterRevoke = await ShareLocationRepository.getByShareId(shareToRevoke.shareId);
  const isValidAfterRevoke = ShareLocationService.isShareValid(afterRevoke);

  assert(
    revokeResult.success && afterRevoke?.status === 'REVOKED' && !isValidAfterRevoke,
    'H',
    'Partage révoqué avec succès, status = REVOKED, non supprimé physiquement'
  );

  // -------------------------------------------------------------
  // Test I: autre userId ne peut pas révoquer
  // -------------------------------------------------------------
  const shareOwnerOnly = await ShareLocationService.createShare(
    { lat: 5.37, lng: -4.02, accuracy: 10, locationAvailable: true },
    'legitimate_owner',
    'Legit Owner'
  );
  const unauthorizedRevoke = await ShareLocationService.revokeShare(shareOwnerOnly.shareId, 'attacker_user_999');
  const stillActive = await ShareLocationRepository.getByShareId(shareOwnerOnly.shareId);

  assert(
    !unauthorizedRevoke.success && stillActive?.status === 'ACTIVE',
    'I',
    'Un utilisateur différent ne peut pas révoquer le partage (rejet d’autorisation strict)'
  );

  // -------------------------------------------------------------
  // Test J: URL ne contient aucune coordonnée
  // -------------------------------------------------------------
  const shareUrl = ShareLocationService.getShareUrl(shareOwnerOnly.shareId);
  const urlClean =
    (shareUrl === `/s/${shareOwnerOnly.shareId}` || shareUrl === `/position-partagee/${shareOwnerOnly.shareId}`) &&
    !shareUrl.includes('lat') &&
    !shareUrl.includes('lng') &&
    !shareUrl.includes('5.37') &&
    !shareUrl.includes('legitimate_owner');

  assert(urlClean, 'J', `URL pure et sécurisée générée: ${shareUrl}`);

  // -------------------------------------------------------------
  // Test K: aucune dépendance à Google Maps
  // -------------------------------------------------------------
  const serviceContent = await import('fs').then(fs =>
    fs.readFileSync('./src/services/ShareLocationService.ts', 'utf-8')
  );
  const repoContent = await import('fs').then(fs =>
    fs.readFileSync('./src/repositories/ShareLocationRepository.ts', 'utf-8')
  );
  const noGoogleMaps = !serviceContent.includes('google.com/maps') && !repoContent.includes('google.com/maps');
  assert(noGoogleMaps, 'K', 'Aucune dépendance ni appel vers Google Maps');

  // -------------------------------------------------------------
  // Test L: aucune dépendance à Firebase Dynamic Links
  // -------------------------------------------------------------
  const noDynamicLinks =
    !serviceContent.includes('page.link') &&
    !serviceContent.includes('dynamicLinks') &&
    !repoContent.includes('page.link') &&
    !repoContent.includes('dynamicLinks');
  assert(noDynamicLinks, 'L', 'Aucune dépendance à Firebase Dynamic Links');

  // -------------------------------------------------------------
  // Résumé
  // -------------------------------------------------------------
  console.log(`\n=== BILAN: ${passed}/12 RÉUSSIS, ${failed} ÉCHECS ===`);
  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runVerification().catch(err => {
  console.error('Erreur lors de l’exécution des tests:', err);
  process.exit(1);
});
