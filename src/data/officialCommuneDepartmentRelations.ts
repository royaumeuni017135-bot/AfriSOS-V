/**
 * AfriSOS — Référentiel Officiel des Relations Communes ➔ Départements (Phase 11D)
 *
 * Source officielle de rattachement déterministe :
 * 1. DGAT — Ministère de l'Intérieur et de la Sécurité :
 *    https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/
 * 2. Décret n° 2012-612 du 4 juillet 2012 portant création de circonscriptions administratives
 * 3. data.gouv.ci — Liste des circonscriptions administratives et communes
 * 4. RGPH 2021 officiel (INS / Ministère du Plan et du Développement)
 *
 * Règles strictes :
 * - Aucune proximité GPS
 * - Aucun rattachement supposé par simple ressemblance de nom
 * - Strict respect des décrets et données administratives officielles
 */

export interface OfficialCommuneDepartmentRelation {
  communeName: string;
  departmentName: string;
  source: string;
  sourceUrl: string;
  sourceDate: string;
  comment?: string;
}

export const CI_OFFICIAL_COMMUNE_DEPT_VERSION = "RGPH-2021 / DGAT-2024 / Décrets 2012-612 & 2020-767";
export const CI_OFFICIAL_COMMUNE_DEPT_SOURCE_NAME = "Direction Générale de l'Administration du Territoire (DGAT) & Data.gouv.ci";
export const CI_OFFICIAL_COMMUNE_DEPT_SOURCE_URL = "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/";

export const OFFICIAL_COMMUNE_DEPARTMENT_RELATIONS_LIST: OfficialCommuneDepartmentRelation[] = [
  // District Autonome d'Abidjan (14 communes rattachées au Département d'Abidjan)
  {
    communeName: "Abobo",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Adjamé",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Anyama",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Abidjan"
  },
  {
    communeName: "Attécoubé",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Attinguié",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture d'Anyama, Département d'Abidjan"
  },
  {
    communeName: "Bingerville",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Abidjan"
  },
  {
    communeName: "Cocody",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Koumassi",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Marcory",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Plateau",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Port-Bouët",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Songon",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Abidjan"
  },
  {
    communeName: "Treichville",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },
  {
    communeName: "Yopougon",
    departmentName: "Abidjan",
    source: "DGAT / Décret n° 2012-612 portant organisation du District Autonome d'Abidjan",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune urbaine du Département d'Abidjan"
  },

  // District Autonome de Yamoussoukro (2 communes restantes)
  {
    communeName: "Zatta",
    departmentName: "Yamoussoukro",
    source: "DGAT / Décret n° 2012-612 / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Yamoussoukro"
  },
  {
    communeName: "Logodjigui",
    departmentName: "",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://data.gouv.ci/datasets/liste-des-circonscriptions-administratives-et-des-communes",
    sourceDate: "2024-01-15",
    comment: "Entité absente des décrets et registres administratifs officiels (DGAT/RGPH 2021)"
  },

  // Région de La Mé (2 communes)
  {
    communeName: "Afféry",
    departmentName: "Akoupé",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Akoupé"
  },
  {
    communeName: "Agou",
    departmentName: "Adzopé",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Adzopé"
  },

  // Région du Moronou (1 commune)
  {
    communeName: "Anoumaba",
    departmentName: "M'Batto",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de M'Batto"
  },

  // Région du Sud-Comoé (4 communes)
  {
    communeName: "Assinie-Mafia",
    departmentName: "Adiaké",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Adiaké"
  },
  {
    communeName: "Ayamé",
    departmentName: "Aboisso",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Aboisso"
  },
  {
    communeName: "Bonoua",
    departmentName: "Grand-Bassam",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Grand-Bassam"
  },
  {
    communeName: "Maféré",
    departmentName: "Aboisso",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Aboisso"
  },

  // Région du Gontougo (2 communes)
  {
    communeName: "Assuéffry",
    departmentName: "Transua",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Transua"
  },
  {
    communeName: "Kouassi-Datékro",
    departmentName: "Koun-Fao",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Koun-Fao"
  },

  // Région de l'Agnéby-Tiassa (3 communes)
  {
    communeName: "Azaguié",
    departmentName: "Agboville",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Agboville"
  },
  {
    communeName: "N'douci",
    departmentName: "Tiassalé",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Tiassalé"
  },
  {
    communeName: "Rubino",
    departmentName: "Agboville",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Agboville"
  },

  // Région du Kabadougou (4 communes)
  {
    communeName: "Bako",
    departmentName: "Odienné",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Odienné"
  },
  {
    communeName: "Dioulatiédougou",
    departmentName: "Odienné",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Odienné"
  },
  {
    communeName: "Goulia",
    departmentName: "Kaniasso",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture du Département de Kaniasso (Région du Folon)"
  },
  {
    communeName: "Seydougou",
    departmentName: "Gbéléban",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Gbéléban"
  },

  // Région du Hambol (8 communes)
  {
    communeName: "Bassawa",
    departmentName: "Dabakala",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Dabakala"
  },
  {
    communeName: "Boniérédougou",
    departmentName: "Dabakala",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Dabakala"
  },
  {
    communeName: "Foumbolo",
    departmentName: "Dabakala",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Dabakala"
  },
  {
    communeName: "Fronan",
    departmentName: "Katiola",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Katiola"
  },
  {
    communeName: "Satama-Sokoro",
    departmentName: "Dabakala",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Dabakala"
  },
  {
    communeName: "Satama-Sokoura",
    departmentName: "Dabakala",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Dabakala"
  },
  {
    communeName: "Tafiré",
    departmentName: "Niakaramandougou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Niakaramandougou"
  },
  {
    communeName: "Tiéningboué",
    departmentName: "Mankono",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture du Département de Mankono (Région du Béré)"
  },

  // Région du Haut-Sassandra (3 communes)
  {
    communeName: "Bédiala",
    departmentName: "Daloa",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Daloa"
  },
  {
    communeName: "Gboguhé",
    departmentName: "Daloa",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Daloa"
  },
  {
    communeName: "Saïoua",
    departmentName: "Issia",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Issia"
  },

  // Région du Tonkpi (5 communes)
  {
    communeName: "Bin-Houyé",
    departmentName: "Zouan-Hounien",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Zouan-Hounien"
  },
  {
    communeName: "Gbonné",
    departmentName: "Biankouma",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Biankouma"
  },
  {
    communeName: "Logoualé",
    departmentName: "Man",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Man"
  },
  {
    communeName: "Sangouiné",
    departmentName: "Man",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Man"
  },
  {
    communeName: "Sipilou",
    departmentName: "Sipilou",
    source: "DGAT / Décret n° 2012-611 / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Département créé en 2012, non présent dans la liste des 109 départements du registre"
  },

  // Région de Gbêkê (4 communes)
  {
    communeName: "Bodokro",
    departmentName: "Béoumi",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Béoumi"
  },
  {
    communeName: "Bouaké",
    departmentName: "Bouaké",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Bouaké"
  },
  {
    communeName: "Brobo",
    departmentName: "Bouaké",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Bouaké"
  },
  {
    communeName: "Diabo",
    departmentName: "Botro",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Botro"
  },
  {
    communeName: "Djebonoua",
    departmentName: "Bouaké",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Bouaké"
  },

  // Région du Bafing (4 communes)
  {
    communeName: "Booko",
    departmentName: "Koro",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Koro"
  },
  {
    communeName: "Borotou",
    departmentName: "Koro",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Koro"
  },
  {
    communeName: "Djibrosso",
    departmentName: "Kani",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture du Département de Kani (Région du Worodougou)"
  },
  {
    communeName: "Guintéguéla",
    departmentName: "Touba",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Touba"
  },

  // Région du Tchologo (3 communes)
  {
    communeName: "Diawala",
    departmentName: "Ouangolodougou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Ouangolodougou"
  },
  {
    communeName: "Koumbala",
    departmentName: "Ferkessédougou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Ferkessédougou"
  },
  {
    communeName: "Niéllé",
    departmentName: "Ouangolodougou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Ouangolodougou"
  },

  // Région du Gôh (3 communes)
  {
    communeName: "Diégonéfla",
    departmentName: "Oumé",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Oumé"
  },
  {
    communeName: "Guibéroua",
    departmentName: "Gagnoa",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Gagnoa"
  },
  {
    communeName: "Ouragahio",
    departmentName: "Gagnoa",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Gagnoa"
  },

  // Région du Worodougou (5 communes)
  {
    communeName: "Dualla",
    departmentName: "Séguéla",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Séguéla"
  },
  {
    communeName: "Massala",
    departmentName: "Séguéla",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Séguéla"
  },
  {
    communeName: "Morondo",
    departmentName: "Kani",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Kani"
  },
  {
    communeName: "Sifié",
    departmentName: "Séguéla",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Séguéla"
  },
  {
    communeName: "Worofla",
    departmentName: "Séguéla",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Séguéla"
  },

  // Région de l'Iffou (1 commune)
  {
    communeName: "Ettrokro",
    departmentName: "Daoukro",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Daoukro"
  },

  // Région de la Bagoué (4 communes)
  {
    communeName: "Gbon",
    departmentName: "Kouto",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Kouto"
  },
  {
    communeName: "Kanakono",
    departmentName: "Tengréla",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Tengréla"
  },
  {
    communeName: "Kasséré",
    departmentName: "Boundiali",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Boundiali"
  },
  {
    communeName: "Kolia",
    departmentName: "Kouto",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Kouto"
  },

  // Région de la Marahoué (1 commune)
  {
    communeName: "Gohitafla",
    departmentName: "Gohitafla",
    source: "DGAT / Décret n° 2020-767 du 30 septembre 2020",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Département créé en 2020, non présent dans la liste des 109 départements du registre"
  },

  // Région de San-Pédro (2 communes)
  {
    communeName: "Grabo",
    departmentName: "Tabou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Tabou"
  },
  {
    communeName: "Grand-Béréby",
    departmentName: "San-Pédro",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de San-Pédro"
  },

  // Région de la Nawa (2 communes)
  {
    communeName: "Grand-Zattry",
    departmentName: "Soubré",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Soubré"
  },
  {
    communeName: "Mayo",
    departmentName: "Soubré",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Commune rattachée au Département de Soubré"
  },

  // Région du Poro (6 communes)
  {
    communeName: "Guiembé",
    departmentName: "Dikodougou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Dikodougou"
  },
  {
    communeName: "Karakoro",
    departmentName: "Korhogo",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Korhogo"
  },
  {
    communeName: "Komborodougou",
    departmentName: "Korhogo",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Korhogo"
  },
  {
    communeName: "Napié",
    departmentName: "Korhogo",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Korhogo"
  },
  {
    communeName: "Niofoin",
    departmentName: "Korhogo",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Korhogo"
  },
  {
    communeName: "Sirasso",
    departmentName: "Korhogo",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Korhogo"
  },

  // Région du Lôh-Djiboua (3 communes)
  {
    communeName: "Didoko",
    departmentName: "Divo",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Divo"
  },
  {
    communeName: "Hiré",
    departmentName: "Divo",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Divo"
  },
  {
    communeName: "Zikisso",
    departmentName: "Lakota",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Lakota"
  },

  // Région du Bélier (2 communes)
  {
    communeName: "Kokoumbo",
    departmentName: "Toumodi",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Toumodi"
  },
  {
    communeName: "Tié-N'Diékro",
    departmentName: "Didiévi",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Didiévi"
  },

  // Région du Béré (3 communes)
  {
    communeName: "Kongasso",
    departmentName: "Kounahiri",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Kounahiri"
  },
  {
    communeName: "Koonan",
    departmentName: "Ouaninou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture du Département de Ouaninou (Région du Bafing)"
  },
  {
    communeName: "Sarhala",
    departmentName: "Mankono",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Mankono"
  },

  // Région de l'Indénié-Djuablin (1 commune)
  {
    communeName: "Niablé",
    departmentName: "Abengourou",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département d'Abengourou"
  },

  // Région du Folon (1 commune)
  {
    communeName: "Tiénko",
    departmentName: "Minignan",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Minignan"
  },

  // Région du Guémon (1 commune)
  {
    communeName: "Tieny-Seably",
    departmentName: "Facobly",
    source: "DGAT / RGPH 2021",
    sourceUrl: "https://dgat.interieur.gouv.ci/creation-de-circonscriptions-administratives/",
    sourceDate: "2024-01-15",
    comment: "Sous-préfecture et commune du Département de Facobly"
  }
];
