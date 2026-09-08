import { OFFICIAL_COMMUNES_LIST, CI_OFFICIAL_COMMUNES_SOURCE_NAME, CI_OFFICIAL_COMMUNES_SOURCE_URL, CI_OFFICIAL_COMMUNES_VERSION } from '../src/data/officialCommunes';
import { TerritoryRegistryRepository, generateCommuneId, normalizeTerritoryName } from '../src/repositories/TerritoryRegistryRepository';
import { TerritoryNode } from '../src/types/territory';

async function main() {
  console.log('=== PHASE 11G VERIFICATION SCRIPT ===');
  console.log('1. Vérification source officielle:');
  console.log(' - Nombre d\'entrées dans OFFICIAL_COMMUNES_LIST:', OFFICIAL_COMMUNES_LIST.length);
  if (OFFICIAL_COMMUNES_LIST.length !== 201) {
    throw new Error(`Anomalie: OFFICIAL_COMMUNES_LIST contient ${OFFICIAL_COMMUNES_LIST.length} entrées au lieu de 201.`);
  }

  // 1. Audit Avant Modification
  console.log('\n2. Audit avant modification:');
  const auditAvant = TerritoryRegistryRepository.auditBeforePhase11G();
  console.log(JSON.stringify(auditAvant, null, 2));

  // 2. Premier Import
  console.log('\n3. Exécution Premier Import:');
  const importResult1 = TerritoryRegistryRepository.importPhase11GOfficialCommunes();
  console.log(JSON.stringify(importResult1, null, 2));

  // 3. Audit Après Premier Import
  console.log('\n4. Audit après premier import:');
  const auditApres = TerritoryRegistryRepository.auditBeforePhase11G();
  console.log(JSON.stringify(auditApres, null, 2));

  // 4. Deuxième Import (Test d'idempotence)
  console.log('\n5. Exécution Deuxième Import (Idempotence):');
  const importResult2 = TerritoryRegistryRepository.importPhase11GOfficialCommunes();
  console.log(JSON.stringify(importResult2, null, 2));

  // 5. Vérification Préservation Historique
  console.log('\n6. Contrôle de préservation des nœuds historiques:');
  const allNodesAfter = TerritoryRegistryRepository.getAllNodes();
  const villes = allNodesAfter.filter(n => n.type === 'VILLE');
  const quartiers = allNodesAfter.filter(n => n.type === 'QUARTIER');
  const localites = allNodesAfter.filter(n => n.type === 'LOCALITE');
  const campements = allNodesAfter.filter(n => n.type === 'CAMPEMENT');
  const communes = allNodesAfter.filter(n => n.type === 'COMMUNE');

  console.log(' - VILLES:', villes.length, '(attendu: 12)');
  console.log(' - QUARTIERS:', quartiers.length, '(attendu: 130)');
  console.log(' - LOCALITÉS:', localites.length, '(attendu: 47)');
  console.log(' - CAMPEMENTS:', campements.length, '(attendu: 1)');
  console.log(' - COMMUNES:', communes.length, '(attendu: 201)');
  console.log(' - TOTAL NOEUDS:', allNodesAfter.length, '(attendu: 391)');

  process.exit(0);
}

main().catch(err => {
  console.error('Erreur:', err);
  process.exit(1);
});
