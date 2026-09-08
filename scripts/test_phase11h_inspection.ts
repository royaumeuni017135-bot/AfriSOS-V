import { 
  OFFICIAL_DEPARTMENTS_LIST, 
  CI_OFFICIAL_DEPARTMENTS_SOURCE_NAME, 
  CI_OFFICIAL_DEPARTMENTS_SOURCE_URL, 
  CI_OFFICIAL_DEPARTMENTS_VERSION 
} from '../src/data/officialDepartments';
import { normalizeTerritoryName } from '../src/repositories/TerritoryRegistryRepository';

async function main() {
  console.log('=== AUDIT DU RÉFÉRENTIEL OFFICIAL_DEPARTMENTS_LIST ===');
  console.log('Source Name:', CI_OFFICIAL_DEPARTMENTS_SOURCE_NAME);
  console.log('Source URL:', CI_OFFICIAL_DEPARTMENTS_SOURCE_URL);
  console.log('Source Version:', CI_OFFICIAL_DEPARTMENTS_VERSION);
  console.log('Total entries:', OFFICIAL_DEPARTMENTS_LIST.length);

  // Vérifier entrées vides
  const emptyNames = OFFICIAL_DEPARTMENTS_LIST.filter(d => !d.officialName || d.officialName.trim() === '');
  console.log('Empty names count:', emptyNames.length);

  // Vérifier doublons de noms
  const nameMap = new Map<string, number>();
  const normalizedNameMap = new Map<string, string[]>();

  for (const d of OFFICIAL_DEPARTMENTS_LIST) {
    nameMap.set(d.officialName, (nameMap.get(d.officialName) || 0) + 1);
    const norm = normalizeTerritoryName(d.officialName);
    if (!normalizedNameMap.has(norm)) {
      normalizedNameMap.set(norm, []);
    }
    normalizedNameMap.get(norm)!.push(d.officialName);
  }

  const duplicatesExact: string[] = [];
  nameMap.forEach((cnt, name) => {
    if (cnt > 1) duplicatesExact.push(`${name} (${cnt} fois)`);
  });
  console.log('Duplicate exact names:', duplicatesExact);

  const duplicatesNorm: string[] = [];
  normalizedNameMap.forEach((names, norm) => {
    if (names.length > 1) duplicatesNorm.push(`${norm}: [${names.join(', ')}]`);
  });
  console.log('Duplicate normalized names:', duplicatesNorm);

  // Vérifier cas spécifiques
  const gohitafla = OFFICIAL_DEPARTMENTS_LIST.find(d => normalizeTerritoryName(d.officialName) === 'gohitafla');
  const sipilou = OFFICIAL_DEPARTMENTS_LIST.find(d => normalizeTerritoryName(d.officialName) === 'sipilou');
  const abidjan = OFFICIAL_DEPARTMENTS_LIST.find(d => normalizeTerritoryName(d.officialName) === 'abidjan');
  const yamoussoukro = OFFICIAL_DEPARTMENTS_LIST.find(d => normalizeTerritoryName(d.officialName) === 'yamoussoukro');

  console.log('\nCas particuliers:');
  console.log(' - Gohitafla présent:', !!gohitafla, gohitafla);
  console.log(' - Sipilou présent:', !!sipilou, sipilou);
  console.log(' - Abidjan présent:', !!abidjan, abidjan);
  console.log(' - Yamoussoukro présent:', !!yamoussoukro, yamoussoukro);

  // Vérifier provenance de chaque entrée
  let missingSourceType = 0;
  let missingSourceName = 0;
  let missingSourceUrl = 0;
  let missingSourceVersion = 0;
  let missingVerifiedAt = 0;
  let missingVerifiedBy = 0;

  for (const d of OFFICIAL_DEPARTMENTS_LIST) {
    if (!d.sourceType) missingSourceType++;
    if (!d.sourceName) missingSourceName++;
    if (!d.sourceUrl) missingSourceUrl++;
    if (!d.sourceVersion) missingSourceVersion++;
    if (!d.verifiedAt) missingVerifiedAt++;
    if (!d.verifiedBy) missingVerifiedBy++;
  }

  console.log('\nAudit provenance:');
  console.log(' - Missing sourceType:', missingSourceType);
  console.log(' - Missing sourceName:', missingSourceName);
  console.log(' - Missing sourceUrl:', missingSourceUrl);
  console.log(' - Missing sourceVersion:', missingSourceVersion);
  console.log(' - Missing verifiedAt:', missingVerifiedAt);
  console.log(' - Missing verifiedBy:', missingVerifiedBy);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
