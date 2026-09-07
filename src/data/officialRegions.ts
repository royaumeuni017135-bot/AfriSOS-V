/**
 * Source d'Information Institutionnelle Officielle (Phase 10C)
 * Ministère de l'Intérieur et de la Sécurité
 * Direction Générale de l'Administration du Territoire (DGAT)
 * Décret n° 2013-294 du 02 mai 2013 portant érection des régions en collectivités territoriales.
 */

export const CI_OFFICIAL_REGIONS_SOURCE_NAME = "Ministère de l'Intérieur et de la Sécurité - Direction Générale de l'Administration du Territoire (DGAT)";
export const CI_OFFICIAL_REGIONS_SOURCE_URL = "https://www.interieur.gouv.ci";
export const CI_OFFICIAL_REGIONS_VERSION = "Décret n° 2013-294 du 02 mai 2013";

export interface OfficialRegionEntry {
  officialName: string;
  officialCode?: string;
  officialSourceId?: string;
}

export const OFFICIAL_REGIONS_LIST: OfficialRegionEntry[] = [
  { officialName: "Agnéby-Tiassa" },
  { officialName: "Bafing" },
  { officialName: "Bagoué" },
  { officialName: "Bélier" },
  { officialName: "Béré" },
  { officialName: "Bounkani" },
  { officialName: "Cavally" },
  { officialName: "Folon" },
  { officialName: "Gbêkê" },
  { officialName: "Gbôklé" },
  { officialName: "Gôh" },
  { officialName: "Gontougo" },
  { officialName: "Grands Ponts" },
  { officialName: "Guémon" },
  { officialName: "Hambol" },
  { officialName: "Haut-Sassandra" },
  { officialName: "Iffou" },
  { officialName: "Indénié-Djuablin" },
  { officialName: "Kabadougou" },
  { officialName: "La Mé" },
  { officialName: "Lôh-Djiboua" },
  { officialName: "Marahoué" },
  { officialName: "Moronou" },
  { officialName: "Nawa" },
  { officialName: "N'Zi" },
  { officialName: "Poro" },
  { officialName: "San Pedro" },
  { officialName: "Sud-Comoé" },
  { officialName: "Tchologo" },
  { officialName: "Tonkpi" },
  { officialName: "Worodougou" }
];
