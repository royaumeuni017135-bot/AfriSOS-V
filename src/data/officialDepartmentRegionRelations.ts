/**
 * Référentiel Officiel des Relations Départements ➔ Régions / Districts Autonomes (Phase 11I)
 *
 * Source institutionnelle certifiée :
 * 1. Direction Générale de l'Administration du Territoire (DGAT) — Ministère de l'Intérieur et de la Sécurité :
 *    https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/
 * 2. Décret n° 2011-263 du 28 septembre 2011 portant organisation du territoire national en Districts et Régions
 * 3. Décret n° 2013-294 du 02 mai 2013 portant érection des régions en collectivités territoriales
 * 4. Recensement Général de la Population et de l'Habitat (RGPH 2021 / INS)
 *
 * Règles strictes Phase 11I :
 * - Moteur déterministe
 * - Aucune proximité GPS
 * - Aucun rattachement supposé par simple ressemblance
 * - Traitement explicite des Districts Autonomes (Abidjan, Yamoussoukro, Attiégouakro)
 */

export interface OfficialDepartmentRegionRelation {
  departmentName: string;
  regionName?: string;
  isAutonomousDistrict?: boolean;
  districtName?: string;
  source: string;
  sourceUrl: string;
  sourceDate: string;
  comment?: string;
}

export const CI_OFFICIAL_DEPT_REGION_SOURCE_NAME = "Direction Générale de l'Administration du Territoire (DGAT) — Ministère de l'Intérieur et de la Sécurité";
export const CI_OFFICIAL_DEPT_REGION_SOURCE_URL = "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/";
export const CI_OFFICIAL_DEPT_REGION_VERSION = "Décret n° 2011-263 / Décret n° 2013-294 / RGPH-2021 / DGAT-2024";

export const OFFICIAL_DEPARTMENT_REGION_RELATIONS_LIST: OfficialDepartmentRegionRelation[] = [
  // Districts Autonomes (Départements hors des 31 régions)
  {
    departmentName: "Abidjan",
    isAutonomousDistrict: true,
    districtName: "District Autonome d'Abidjan",
    source: "DGAT / Décret n° 2011-263 portant organisation du territoire national",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Département unique du District Autonome d'Abidjan (Hors des 31 régions)"
  },
  {
    departmentName: "Yamoussoukro",
    isAutonomousDistrict: true,
    districtName: "District Autonome de Yamoussoukro",
    source: "DGAT / Décret n° 2011-263 portant organisation du territoire national",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Chef-lieu du District Autonome de Yamoussoukro (Hors des 31 régions)"
  },
  {
    departmentName: "Attiégouakro",
    isAutonomousDistrict: true,
    districtName: "District Autonome de Yamoussoukro",
    source: "DGAT / Décret n° 2011-263 portant organisation du territoire national",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Département rattaché au District Autonome de Yamoussoukro (Hors des 31 régions)"
  },

  // 1. Indénié-Djuablin (3 départements)
  { departmentName: "Abengourou", regionName: "Indénié-Djuablin", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Agnibilékrou", regionName: "Indénié-Djuablin", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Bettié", regionName: "Indénié-Djuablin", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 2. Sud-Comoé (4 départements)
  { departmentName: "Aboisso", regionName: "Sud-Comoé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Adiaké", regionName: "Sud-Comoé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Grand-Bassam", regionName: "Sud-Comoé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Tiapoum", regionName: "Sud-Comoé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 3. La Mé (4 départements)
  { departmentName: "Adzopé", regionName: "La Mé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Akoupé", regionName: "La Mé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Alépé", regionName: "La Mé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Yakassé-Attobrou", regionName: "La Mé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 4. Agnéby-Tiassa (4 départements)
  { departmentName: "Agboville", regionName: "Agnéby-Tiassa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Sikensi", regionName: "Agnéby-Tiassa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Taabo", regionName: "Agnéby-Tiassa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Tiassalé", regionName: "Agnéby-Tiassa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 5. Moronou (3 départements)
  { departmentName: "Arrah", regionName: "Moronou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Bongouanou", regionName: "Moronou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "M'Batto", regionName: "Moronou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 6. Guémon (4 départements)
  { departmentName: "Bangolo", regionName: "Guémon", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Duékoué", regionName: "Guémon", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Facobly", regionName: "Guémon", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Kouibly", regionName: "Guémon", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 7. Tonkpi (5 départements)
  { departmentName: "Biankouma", regionName: "Tonkpi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Danané", regionName: "Tonkpi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Man", regionName: "Tonkpi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Sipilou", regionName: "Tonkpi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Zouan-Hounien", regionName: "Tonkpi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 8. Cavally (4 départements)
  { departmentName: "Bloléquin", regionName: "Cavally", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Guiglo", regionName: "Cavally", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Taï", regionName: "Cavally", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Toulépleu", regionName: "Cavally", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 9. N'Zi (3 départements)
  { departmentName: "Bocanda", regionName: "N'Zi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Dimbokro", regionName: "N'Zi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Kouassi-Kouassikro", regionName: "N'Zi", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 10. Gontougo (5 départements)
  { departmentName: "Bondoukou", regionName: "Gontougo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Koun-Fao", regionName: "Gontougo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Sandégué", regionName: "Gontougo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Tanda", regionName: "Gontougo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Transua", regionName: "Gontougo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 11. Marahoué (4 départements officiels)
  { departmentName: "Bonon", regionName: "Marahoué", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Bouaflé", regionName: "Marahoué", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Sinfra", regionName: "Marahoué", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Zuénoula", regionName: "Marahoué", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 12. Gbêkê (4 départements)
  { departmentName: "Botro", regionName: "Gbêkê", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Béoumi", regionName: "Gbêkê", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Bouaké", regionName: "Gbêkê", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Sakassou", regionName: "Gbêkê", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 13. Bounkani (4 départements)
  { departmentName: "Bouna", regionName: "Bounkani", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Doropo", regionName: "Bounkani", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Nassian", regionName: "Bounkani", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Téhini", regionName: "Bounkani", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 14. Bagoué (3 départements)
  { departmentName: "Boundiali", regionName: "Bagoué", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Kouto", regionName: "Bagoué", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Tengréla", regionName: "Bagoué", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 15. Nawa (4 départements)
  { departmentName: "Buyo", regionName: "Nawa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Guéyo", regionName: "Nawa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Méagui", regionName: "Nawa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Soubré", regionName: "Nawa", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 16. Hambol (3 départements)
  { departmentName: "Dabakala", regionName: "Hambol", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Katiola", regionName: "Hambol", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Niakaramandougou", regionName: "Hambol", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 17. Grands Ponts (3 départements)
  { departmentName: "Dabou", regionName: "Grands Ponts", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Grand-Lahou", regionName: "Grands Ponts", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Jacqueville", regionName: "Grands Ponts", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 18. Haut-Sassandra (4 départements)
  { departmentName: "Daloa", regionName: "Haut-Sassandra", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Issia", regionName: "Haut-Sassandra", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Vavoua", regionName: "Haut-Sassandra", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Zoukougbeu", regionName: "Haut-Sassandra", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 19. Iffou (4 départements)
  { departmentName: "Daoukro", regionName: "Iffou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "M'Bahiakro", regionName: "Iffou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Ouellé", regionName: "Iffou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Prikro", regionName: "Iffou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 20. Béré (3 départements)
  { departmentName: "Dianra", regionName: "Béré", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Kounahiri", regionName: "Béré", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Mankono", regionName: "Béré", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 21. Bélier (4 départements)
  { departmentName: "Didiévi", regionName: "Bélier", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Djékanou", regionName: "Bélier", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Tiébissou", regionName: "Bélier", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Toumodi", regionName: "Bélier", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 22. Poro (4 départements)
  { departmentName: "Dikodougou", regionName: "Poro", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Korhogo", regionName: "Poro", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "M'Bengué", regionName: "Poro", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Sinématiali", regionName: "Poro", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 23. Lôh-Djiboua (3 départements)
  { departmentName: "Divo", regionName: "Lôh-Djiboua", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Guitry", regionName: "Lôh-Djiboua", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Lakota", regionName: "Lôh-Djiboua", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 24. Tchologo (3 départements)
  { departmentName: "Ferkessédougou", regionName: "Tchologo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Kong", regionName: "Tchologo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Ouangolodougou", regionName: "Tchologo", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 25. Gbôklé (2 départements)
  { departmentName: "Fresco", regionName: "Gbôklé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Sassandra", regionName: "Gbôklé", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 26. Gôh (2 départements)
  { departmentName: "Gagnoa", regionName: "Gôh", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Oumé", regionName: "Gôh", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 27. Kabadougou (5 départements)
  { departmentName: "Gbéléban", regionName: "Kabadougou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Madinani", regionName: "Kabadougou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Odienné", regionName: "Kabadougou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Samatiguila", regionName: "Kabadougou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Séguélon", regionName: "Kabadougou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 28. Worodougou (2 départements)
  { departmentName: "Kani", regionName: "Worodougou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Séguéla", regionName: "Worodougou", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 29. Folon (2 départements)
  { departmentName: "Kaniasso", regionName: "Folon", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Minignan", regionName: "Folon", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 30. Bafing (3 départements)
  { departmentName: "Koro", regionName: "Bafing", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Ouaninou", regionName: "Bafing", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Touba", regionName: "Bafing", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },

  // 31. San Pedro (2 départements)
  { departmentName: "San-Pédro", regionName: "San Pedro", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" },
  { departmentName: "Tabou", regionName: "San Pedro", source: CI_OFFICIAL_DEPT_REGION_SOURCE_NAME, sourceUrl: CI_OFFICIAL_DEPT_REGION_SOURCE_URL, sourceDate: "2024-01-15" }
];
