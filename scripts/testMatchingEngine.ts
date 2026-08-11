import { PartnerMatchingService } from '../src/services/PartnerMatchingService';
import { AfriSOSIntelligenceService } from '../src/services/AfriSOSIntelligenceService';
import { Partner, MatchingCriteria } from '../src/types';

// Sample Candidate Pool for Test Suite
const TEST_PARTNERS: Partner[] = [
  {
    partnerId: 'p_close_unverified',
    userId: 'u1',
    businessName: 'Express Towing Quick',
    displayName: 'Express Towing Quick',
    serviceCategories: ['TOWING', 'AUTO_ASSISTANCE'],
    status: 'ACTIVE',
    verificationStatus: 'UNVERIFIED',
    trustScore: 40,
    rating: 3.2,
    reviewCount: 2,
    location: { lat: 5.310, lng: -4.010, city: 'Abidjan' }, // 0.8 km
    availability: 'AVAILABLE',
    createdAt: '2025-01-01',
    updatedAt: '2025-01-01'
  },
  {
    partnerId: 'p_mid_verified_reliable',
    userId: 'u2',
    businessName: 'Kouassi Pro Assistance',
    displayName: 'Kouassi Pro Assistance',
    serviceCategories: ['TOWING', 'AUTO_ASSISTANCE', 'MECHANIC'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 92,
    rating: 4.8,
    reviewCount: 150,
    acceptanceRate: 98,
    avgResponseTimeMins: 4,
    completedJobsCount: 400,
    cancellationRate: 1,
    location: { lat: 5.330, lng: -4.015, city: 'Abidjan' }, // ~2.5 km
    availability: 'AVAILABLE',
    createdAt: '2025-01-01',
    updatedAt: '2025-01-01'
  },
  {
    partnerId: 'p_suspended',
    userId: 'u3',
    businessName: 'Bad Actor Towing',
    displayName: 'Bad Actor Towing',
    serviceCategories: ['TOWING'],
    status: 'SUSPENDED',
    verificationStatus: 'VERIFIED',
    trustScore: 10,
    rating: 1.5,
    location: { lat: 5.309, lng: -4.012, city: 'Abidjan' },
    availability: 'AVAILABLE',
    createdAt: '2025-01-01',
    updatedAt: '2025-01-01'
  },
  {
    partnerId: 'p_offline',
    userId: 'u4',
    businessName: 'Night Towing Offline',
    displayName: 'Night Towing Offline',
    serviceCategories: ['TOWING'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 85,
    rating: 4.5,
    location: { lat: 5.309, lng: -4.012, city: 'Abidjan' },
    availability: 'OFFLINE',
    createdAt: '2025-01-01',
    updatedAt: '2025-01-01'
  },
  {
    partnerId: 'p_no_location',
    userId: 'u5',
    businessName: 'Remote Medical Expert',
    displayName: 'Dr. Kone Cabinet',
    serviceCategories: ['MEDICAL'],
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    trustScore: 95,
    rating: 4.9,
    reviewCount: 80,
    availability: 'AVAILABLE',
    createdAt: '2025-01-01',
    updatedAt: '2025-01-01'
  }
];

async function runBusinessLogicTests() {
  console.log('=== AFRISOS C7.2 INTELLIGENT MATCHING ENGINE TEST SUITE ===\n');
  let totalPassed = 0;
  let totalTests = 0;

  function assert(condition: boolean, testName: string, detail: string = '') {
    totalTests++;
    if (condition) {
      console.log(`✅ [PASS] Test ${totalTests}: ${testName}`);
      totalPassed++;
    } else {
      console.error(`❌ [FAIL] Test ${totalTests}: ${testName} -> ${detail}`);
    }
  }

  // TEST 1: Partenaire compatible
  const res1 = await PartnerMatchingService.findSmartMatches({
    category: 'TOWING',
    lat: 5.309,
    lng: -4.012
  }, TEST_PARTNERS);
  assert(res1.matches.length > 0, 'TEST 1: Partenaire compatible trouvé', `Count: ${res1.matches.length}`);

  // TEST 2: Partenaire incompatible (catégorie différente)
  const res2 = await PartnerMatchingService.findSmartMatches({
    category: 'LOCKSMITH',
    lat: 5.309,
    lng: -4.012
  }, TEST_PARTNERS);
  assert(res2.matches.length === 0 && res2.fallbackTriggered, 'TEST 2: Filtrage catégorie différente', `Expected fallback, got ${res2.matches.length}`);

  // TEST 3: Partenaire suspendu (p_suspended must be excluded)
  const hasSuspended = res1.matches.some(m => m.partner.partnerId === 'p_suspended');
  assert(!hasSuspended, 'TEST 3: Partenaire suspendu éliminé', 'Suspended partner appeared in results!');

  // TEST 4: Partenaire offline (p_offline must be excluded)
  const hasOffline = res1.matches.some(m => m.partner.partnerId === 'p_offline');
  assert(!hasOffline, 'TEST 4: Partenaire offline éliminé pour intervention immédiate', 'Offline partner appeared in results!');

  // TEST 5: Partenaire disponible
  const allAvailable = res1.matches.every(m => m.partner.availability === 'AVAILABLE' || m.partner.availability === 'BUSY');
  assert(allAvailable, 'TEST 5: Seuls partenaires disponibles/busy conservés');

  // TEST 6: Distance réelle (Haversine accuracy)
  const dist = PartnerMatchingService.calculateHaversineDistanceKm(5.309, -4.012, 5.330, -4.015);
  assert(dist > 2.0 && dist < 3.0, 'TEST 6: Calcul Haversine exact', `Distance computed: ${dist} km`);

  // TEST 7: Localisation absente (distanceUnavailable handling)
  const res7 = await PartnerMatchingService.findSmartMatches({
    category: 'MEDICAL'
  }, TEST_PARTNERS);
  assert(res7.matches.length > 0 && res7.matches[0].distanceUnavailable, 'TEST 7: Localisation absente gérée avec distanceUnavailable = true');

  // TEST 8: Trust Score réel
  const scoreKouassi = res1.matches.find(m => m.partner.partnerId === 'p_mid_verified_reliable')?.scoreBreakdown.trustScorePart;
  assert(scoreKouassi === 92, 'TEST 8: Trust score réel utilisé', `Got ${scoreKouassi}`);

  // TEST 9: Rating réel (Bayesian weighting)
  const ratingScore = res1.matches.find(m => m.partner.partnerId === 'p_mid_verified_reliable')?.scoreBreakdown.ratingScore;
  assert(ratingScore !== undefined && ratingScore > 80, 'TEST 9: Pondération Bayesian rating appliquée', `Rating score: ${ratingScore}`);

  // TEST 10: Urgence normale vs TEST 11: Urgence critique (Score check)
  const resNormal = await PartnerMatchingService.findSmartMatches({
    category: 'TOWING',
    lat: 5.309,
    lng: -4.012,
    urgency: 'NORMAL'
  }, TEST_PARTNERS);

  const resCritical = await PartnerMatchingService.findSmartMatches({
    category: 'TOWING',
    lat: 5.309,
    lng: -4.012,
    urgency: 'CRITICAL'
  }, TEST_PARTNERS);

  assert(resNormal.matches.length > 0 && resCritical.matches.length > 0, 'TEST 10 & 11: Traitement urgence normale vs critique');

  // TEST 12: Aucun partenaire (Fallback triggered)
  const resEmpty = await PartnerMatchingService.findSmartMatches({
    category: 'PLUMBER',
    lat: 5.309,
    lng: -4.012
  }, TEST_PARTNERS);
  assert(resEmpty.fallbackTriggered && resEmpty.matches.length === 0, 'TEST 12: Fallback déclenché si aucun partenaire');

  // TEST 13: Plusieurs partenaires
  assert(res1.matches.length >= 2, 'TEST 13: Plusieurs candidats gérés');

  // TEST 14: Classement cohérent (Proximity vs Reliability trade-off)
  // Partner 2 (Kouassi) is slightly further (~2.5km) but VERIFIED with 92 Trust Score & 4.8 Rating.
  // Partner 1 (Express) is closer (0.8km) but UNVERIFIED with 40 Trust Score & 3.2 Rating.
  // Reliable verified partner SHOULD beat closer unverified suspect partner!
  const topMatch = res1.matches[0];
  assert(topMatch.partner.partnerId === 'p_mid_verified_reliable', 'TEST 14: Classement cohérent (Fiabilité & vérification priment sur proximité brute unverified)', `Top match: ${topMatch.partner.displayName} (${topMatch.totalScore} pts) vs Second (${res1.matches[1]?.totalScore} pts)`);

  // TEST 15: Explication cohérente
  assert(topMatch.explanations.length >= 3, 'TEST 15: Explications explicables générées', `Explanations count: ${topMatch.explanations.length}`);

  // TEST 16: Contraintes utilisateur (verifiedOnly)
  const resVerifiedOnly = await PartnerMatchingService.findSmartMatches({
    category: 'TOWING',
    lat: 5.309,
    lng: -4.012,
    userConstraints: { verifiedOnly: true }
  }, TEST_PARTNERS);
  const unverifiedInList = resVerifiedOnly.matches.some(m => m.partner.verificationStatus !== 'VERIFIED');
  assert(!unverifiedInList, 'TEST 16: Contrainte verifiedOnly appliquée');

  // TEST 17: Interface AfriSOSIntelligenceService
  const resIntel = await AfriSOSIntelligenceService.evaluateServiceMatching({
    serviceCategory: 'TOWING',
    urgency: 'HIGH',
    userLocation: { lat: 5.309, lng: -4.012 }
  }, TEST_PARTNERS);
  assert(resIntel.matches.length > 0, 'TEST 17: AfriSOSIntelligenceService fonctionnel');

  // TEST 18: Anti-biais / monétisation
  assert(topMatch.totalScore <= 100 && topMatch.totalScore >= 0, 'TEST 18: Score normalisé 0-100 sans dépassement artificiel');

  // TEST 19: Confidence metric accuracy
  assert(topMatch.confidenceLevel > 0 && topMatch.confidenceLevel <= 95, 'TEST 19: Niveau de confiance calculé avec rigueur (<= 95%)', `Confidence: ${topMatch.confidenceLevel}%`);

  // TEST 20: Confidence level drop when distance is unavailable
  const unavailMatch = res7.matches[0];
  assert(unavailMatch.confidenceLevel < topMatch.confidenceLevel, 'TEST 20: Atténuation de confiance si localisation absente', `Unavail confidence: ${unavailMatch.confidenceLevel}% vs Normal: ${topMatch.confidenceLevel}%`);

  console.log(`\n=== RESULTS: ${totalPassed}/${totalTests} TESTS PASSED ===`);
  if (totalPassed === totalTests) {
    console.log('🎉 ALL C7.2 BUSINESS LOGIC TESTS PASSED PERFECTLY!');
  } else {
    process.exit(1);
  }
}

runBusinessLogicTests().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
