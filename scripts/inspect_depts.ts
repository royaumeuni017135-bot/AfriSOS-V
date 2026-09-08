import { OFFICIAL_DEPARTMENTS_LIST } from '../src/data/officialDepartments';
import { OFFICIAL_REGIONS_LIST } from '../src/data/officialRegions';

export const DEPARTMENT_TO_REGION_MAP: Record<string, string> = {
  "Abengourou": "Indénié-Djuablin",
  "Agnibilékrou": "Indénié-Djuablin",
  "Bettié": "Indénié-Djuablin",
  "Aboisso": "Sud-Comoé",
  "Adiaké": "Sud-Comoé",
  "Grand-Bassam": "Sud-Comoé",
  "Tiapoum": "Sud-Comoé",
  "Adzopé": "La Mé",
  "Akoupé": "La Mé",
  "Alépé": "La Mé",
  "Yakassé-Attobrou": "La Mé",
  "Agboville": "Agnéby-Tiassa",
  "Sikensi": "Agnéby-Tiassa",
  "Taabo": "Agnéby-Tiassa",
  "Tiassalé": "Agnéby-Tiassa",
  "Arrah": "Moronou",
  "Bongouanou": "Moronou",
  "M'Batto": "Moronou",
  "Bangolo": "Guémon",
  "Duékoué": "Guémon",
  "Facobly": "Guémon",
  "Kouibly": "Guémon",
  "Biankouma": "Tonkpi",
  "Danané": "Tonkpi",
  "Man": "Tonkpi",
  "Sipilou": "Tonkpi",
  "Zouan-Hounien": "Tonkpi",
  "Bloléquin": "Cavally",
  "Guiglo": "Cavally",
  "Taï": "Cavally",
  "Toulépleu": "Cavally",
  "Bocanda": "N'Zi",
  "Dimbokro": "N'Zi",
  "Kouassi-Kouassikro": "N'Zi",
  "Bondoukou": "Gontougo",
  "Koun-Fao": "Gontougo",
  "Sandégué": "Gontougo",
  "Tanda": "Gontougo",
  "Transua": "Gontougo",
  "Bonon": "Marahoué",
  "Bouaflé": "Marahoué",
  "Sinfra": "Marahoué",
  "Zuénoula": "Marahoué",
  "Botro": "Gbêkê",
  "Béoumi": "Gbêkê",
  "Bouaké": "Gbêkê",
  "Sakassou": "Gbêkê",
  "Bouna": "Bounkani",
  "Doropo": "Bounkani",
  "Nassian": "Bounkani",
  "Téhini": "Bounkani",
  "Boundiali": "Bagoué",
  "Kouto": "Bagoué",
  "Tengréla": "Bagoué",
  "Buyo": "Nawa",
  "Guéyo": "Nawa",
  "Méagui": "Nawa",
  "Soubré": "Nawa",
  "Dabakala": "Hambol",
  "Katiola": "Hambol",
  "Niakaramandougou": "Hambol",
  "Dabou": "Grands Ponts",
  "Grand-Lahou": "Grands Ponts",
  "Jacqueville": "Grands Ponts",
  "Daloa": "Haut-Sassandra",
  "Issia": "Haut-Sassandra",
  "Vavoua": "Haut-Sassandra",
  "Zoukougbeu": "Haut-Sassandra",
  "Daoukro": "Iffou",
  "M'Bahiakro": "Iffou",
  "Ouellé": "Iffou",
  "Prikro": "Iffou",
  "Dianra": "Béré",
  "Kounahiri": "Béré",
  "Mankono": "Béré",
  "Didiévi": "Bélier",
  "Djékanou": "Bélier",
  "Tiébissou": "Bélier",
  "Toumodi": "Bélier",
  "Dikodougou": "Poro",
  "Korhogo": "Poro",
  "M'Bengué": "Poro",
  "Sinématiali": "Poro",
  "Divo": "Lôh-Djiboua",
  "Guitry": "Lôh-Djiboua",
  "Lakota": "Lôh-Djiboua",
  "Ferkessédougou": "Tchologo",
  "Kong": "Tchologo",
  "Ouangolodougou": "Tchologo",
  "Fresco": "Gbôklé",
  "Sassandra": "Gbôklé",
  "Gagnoa": "Gôh",
  "Oumé": "Gôh",
  "Gbéléban": "Kabadougou",
  "Madinani": "Kabadougou",
  "Odienné": "Kabadougou",
  "Samatiguila": "Kabadougou",
  "Séguélon": "Kabadougou",
  "Kani": "Worodougou",
  "Séguéla": "Worodougou",
  "Kaniasso": "Folon",
  "Minignan": "Folon",
  "Koro": "Bafing",
  "Ouaninou": "Bafing",
  "Touba": "Bafing",
  "San-Pédro": "San Pedro",
  "Tabou": "San Pedro"
};

const regionNamesInOfficialRegions = OFFICIAL_REGIONS_LIST.map(r => r.officialName);

console.log('--- ANALYSIS OF 109 OFFICIAL DEPARTMENTS ---');
let attachedToRegionCount = 0;
let autonomousDistrictCount = 0;
let unattachedCount = 0;

for (const dept of OFFICIAL_DEPARTMENTS_LIST) {
  const name = dept.officialName;
  const regionName = DEPARTMENT_TO_REGION_MAP[name];
  
  if (name === 'Abidjan' || name === 'Yamoussoukro' || name === 'Attiégouakro') {
    autonomousDistrictCount++;
    console.log(`[DISTRICT AUTONOME] ${name}`);
  } else if (regionName) {
    if (regionNamesInOfficialRegions.includes(regionName)) {
      attachedToRegionCount++;
    } else {
      console.log(`[REGION MISMATCH] ${name} -> ${regionName}`);
    }
  } else {
    unattachedCount++;
    console.log(`[UNATTACHED] ${name}`);
  }
}

console.log(`\nSummary:
- Total Official Departments: ${OFFICIAL_DEPARTMENTS_LIST.length}
- Attached to 31 Regions: ${attachedToRegionCount}
- Autonomous District Departments: ${autonomousDistrictCount} (Abidjan, Yamoussoukro, Attiégouakro)
- Unattached / Missing: ${unattachedCount}`);
