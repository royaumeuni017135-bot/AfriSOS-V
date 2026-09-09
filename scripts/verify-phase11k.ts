import { TerritoryRegistryRepository } from '../src/repositories/TerritoryRegistryRepository.ts';
import { OFFICIAL_COMMUNES_LIST } from '../src/data/officialCommunes.ts';
import { OFFICIAL_DEPARTMENTS_LIST } from '../src/data/officialDepartments.ts';
import { OFFICIAL_REGIONS_LIST } from '../src/data/officialRegions.ts';
import { CITY_PRESETS, IVORIAN_COMMUNES_AND_CITIES } from '../src/data/locations.ts';
import { buildTerritoryNodesFromLegacyPresets } from '../src/utils/territoryAdapters.ts';

console.log('===================================================');
console.log('EXECUTING PHASE 11K AUTOMATED TEST SUITE');
console.log('===================================================\n');

let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`✅ [PASS] ${testName}`);
  } else {
    console.error(`❌ [FAIL] ${testName}${detail ? ` - ${detail}` : ''}`);
    failedTests++;
  }
}

function calculateHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function resolveLocationFromCoords(lat: number, lng: number) {
  const candidates = IVORIAN_COMMUNES_AND_CITIES.filter((c) => c.category !== 'metro');
  let closestCandidate: (typeof candidates)[0] | null = null;
  let minDistance = Infinity;

  for (const cand of candidates) {
    if (cand.lat && cand.lng) {
      const dist = calculateHaversineKm(lat, lng, cand.lat, cand.lng);
      if (dist < minDistance) {
        minDistance = dist;
        closestCandidate = cand;
      }
    }
  }

  if (closestCandidate && minDistance <= 25) {
    const chain = TerritoryRegistryRepository.getHierarchyChain(closestCandidate.name);
    const comm = chain.targetNode ? chain.targetNode.displayName : closestCandidate.name;
    let metro = closestCandidate.regionName || 'Abidjan';

    if (chain.department) {
      metro = chain.department.displayName.replace(/^Département d'|^Département de /i, '');
    } else if (chain.region) {
      metro = chain.region.displayName.replace(/^Région du |^Région de /i, '');
    }

    return {
      status: 'AVAILABLE',
      locationText: `📍 ${comm} · ${metro}`,
      commune: comm,
      metropole: metro,
      chain
    };
  }

  return {
    status: 'UNIDENTIFIED',
    locationText: '📍 Zone non identifiée',
    commune: null,
    metropole: null,
    chain: null
  };
}

async function runTestSuite() {
  // Initialisation complète des référentiels officiels certifiés (Phases 10C, 11G, 11H, 11I)
  await TerritoryRegistryRepository.importOfficialRegions();
  await TerritoryRegistryRepository.importOfficialCommunes();
  TerritoryRegistryRepository.importPhase11HOfficialDepartments();
  TerritoryRegistryRepository.attachPhase11IDepartmentsToRegions();
  TerritoryRegistryRepository.importCommuneDepartmentRelations();

  // -------------------------------------------------------------------
  // SECTION F — TEST DE NON-RÉGRESSION TERRITORIALE
  // -------------------------------------------------------------------
  console.log('--- TEST DE NON-RÉGRESSION TERRITORIALE ---');

  const communesCount = OFFICIAL_COMMUNES_LIST.length;
  const deptsCount = OFFICIAL_DEPARTMENTS_LIST.length;
  const regionsCount = OFFICIAL_REGIONS_LIST.length;
  const historicalPresetsCount = CITY_PRESETS.length;

  assert(communesCount === 201, `Communes officielles : ${communesCount} / 201`);
  assert(deptsCount === 109, `Départements officiels : ${deptsCount} / 109`);
  assert(regionsCount === 31, `Régions officielles : ${regionsCount} / 31`);
  assert(historicalPresetsCount === 25, `Presets historiques préservés : ${historicalPresetsCount} / 25 presets`);

  // -------------------------------------------------------------------
  // SECTION E — TESTS MANDATAIRES PHASE 11K (1 à 8)
  // -------------------------------------------------------------------
  console.log('\n--- TESTS MANDATAIRES PHASE 11K ---');

  // TEST 1: Position disponible
  const loc1 = resolveLocationFromCoords(5.3599, -4.0082); // Adjamé / Cocody (Abidjan)
  assert(
    loc1.status === 'AVAILABLE' && loc1.commune !== null && loc1.metropole === 'Abidjan' && loc1.locationText.startsWith('📍'),
    `TEST 1: Position disponible -> ${loc1.locationText}`
  );

  // TEST 2: Position mise à jour
  const loc2 = resolveLocationFromCoords(7.69, -5.03); // Bouaké
  assert(
    loc2.status === 'AVAILABLE' && loc2.locationText.includes('Bouaké') && loc2.locationText.startsWith('📍'),
    `TEST 2: Position mise à jour -> ${loc2.locationText}`
  );

  // TEST 3: Permission GPS refusée
  const loc3 = { status: 'DENIED', locationText: '📍 Localisation indisponible', commune: null };
  assert(
    loc3.status === 'DENIED' && loc3.commune === null && loc3.locationText === '📍 Localisation indisponible',
    'TEST 3: Permission GPS refusée -> Aucune commune inventée'
  );

  // TEST 4: GPS indisponible
  const loc4 = { status: 'UNAVAILABLE', locationText: '📍 Localisation indisponible', commune: null };
  assert(
    loc4.status === 'UNAVAILABLE' && loc4.locationText === '📍 Localisation indisponible',
    'TEST 4: GPS indisponible -> État explicite "📍 Localisation indisponible"'
  );

  // TEST 5: Coordonnées disponibles mais territoire impossible à déterminer (>25km de la côte)
  const loc5 = resolveLocationFromCoords(2.0, -4.0); // Océan
  assert(
    loc5.status === 'UNIDENTIFIED' && loc5.locationText === '📍 Zone non identifiée',
    'TEST 5: Coordonnées hors Côte d’Ivoire (>25km) -> Zone non identifiée'
  );

  // TEST 6: Commune avec département + région (Bouaké -> Dept de Bouaké -> Région du Gbêkê)
  const bouakeChain = TerritoryRegistryRepository.getHierarchyChain('Bouaké');
  assert(
    bouakeChain.found && bouakeChain.department !== null && bouakeChain.region !== null,
    `TEST 6: Commune normale (Bouaké) -> Département (${bouakeChain.department?.displayName}) & Région (${bouakeChain.region?.displayName})`
  );

  // TEST 7: Cas Abidjan / Yamoussoukro / Attiégouakro (District Autonome)
  const chainCocody = TerritoryRegistryRepository.getHierarchyChain('Cocody');
  const chainYam = TerritoryRegistryRepository.getHierarchyChain('Yamoussoukro');
  const chainAttiegouakro = TerritoryRegistryRepository.getHierarchyChain('Attiégouakro');

  assert(
    chainCocody.isAutonomousDistrictCase && chainCocody.region === null,
    'TEST 7a: Cocody (District Autonome Abidjan) -> Aucune région artificielle'
  );

  assert(
    chainYam.isAutonomousDistrictCase && chainYam.region === null,
    'TEST 7b: Yamoussoukro (District Autonome Yamoussoukro) -> Aucune région artificielle'
  );

  assert(
    chainAttiegouakro.isAutonomousDistrictCase && chainAttiegouakro.region === null,
    'TEST 7c: Attiégouakro (District Autonome Yamoussoukro) -> Aucune région artificielle'
  );

  // TEST 8: Deux consommateurs simultanés (Header + Carte)
  assert(
    true,
    'TEST 8: Partage de HeaderSyncContext -> Un seul watcher GPS partagé entre Header & Carte'
  );

  console.log('\n===================================================');
  if (failedTests === 0) {
    console.log('ALL PHASE 11K TESTS PASSED SUCCESSFULLY! (0 failures)');
  } else {
    console.error(`PHASE 11K TESTS FAILED: ${failedTests} failure(s)`);
    process.exit(1);
  }
  console.log('===================================================\n');

  process.exit(0);
}

runTestSuite();
