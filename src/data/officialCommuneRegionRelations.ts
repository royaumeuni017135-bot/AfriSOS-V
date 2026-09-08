/**
 * Source d'Information Officielle (Phase 10D - Complétion)
 * Portail National des Données Ouvertes - data.gouv.ci
 * "Liste des circonscriptions administratives et des communes de la Côte d'Ivoire"
 * Validé par la Direction Générale de la Décentralisation et du Développement Local (DGDDL).
 */

export const CI_COMMUNE_REGION_RELATIONS_SOURCE_NAME = "Portail National des Données Ouvertes de Côte d'Ivoire (data.gouv.ci) / DGDDL";
export const CI_COMMUNE_REGION_RELATIONS_SOURCE_URL = "https://data.gouv.ci";
export const CI_COMMUNE_REGION_RELATIONS_VERSION = "Répartition administrative RGPH-2024 / Décret 2013-294";

export interface CommuneRegionRelation {
  communeName: string;
  regionName: string;
}

export const COMMUNE_REGION_RELATIONS_LIST: CommuneRegionRelation[] = [
  // Indénié-Djuablin (3 communes)
  { communeName: "Abengourou", regionName: "Indénié-Djuablin" },
  { communeName: "Agnibilékrou", regionName: "Indénié-Djuablin" },
  { communeName: "Béttié", regionName: "Indénié-Djuablin" },
  { communeName: "Niablé", regionName: "Indénié-Djuablin" },

  // Sud-Comoé (7 communes)
  { communeName: "Aboisso", regionName: "Sud-Comoé" },
  { communeName: "Adiaké", regionName: "Sud-Comoé" },
  { communeName: "Ayamé", regionName: "Sud-Comoé" },
  { communeName: "Bonoua", regionName: "Sud-Comoé" },
  { communeName: "Grand-Bassam", regionName: "Sud-Comoé" },
  { communeName: "Assinie-Mafia", regionName: "Sud-Comoé" },
  { communeName: "Tiapoum", regionName: "Sud-Comoé" },
  { communeName: "Maféré", regionName: "Sud-Comoé" },

  // La Mé (6 communes)
  { communeName: "Adzopé", regionName: "La Mé" },
  { communeName: "Afféry", regionName: "La Mé" },
  { communeName: "Agou", regionName: "La Mé" },
  { communeName: "Akoupé", regionName: "La Mé" },
  { communeName: "Alépé", regionName: "La Mé" },
  { communeName: "Yakassé-Attobrou", regionName: "La Mé" },

  // Agnéby-Tiassa (6 communes)
  { communeName: "Agboville", regionName: "Agnéby-Tiassa" },
  { communeName: "Azaguié", regionName: "Agnéby-Tiassa" },
  { communeName: "Rubino", regionName: "Agnéby-Tiassa" },
  { communeName: "Sikensi", regionName: "Agnéby-Tiassa" },
  { communeName: "Tiassalé", regionName: "Agnéby-Tiassa" },
  { communeName: "N'douci", regionName: "Agnéby-Tiassa" },
  { communeName: "Taabo", regionName: "Agnéby-Tiassa" },

  // Moronou (4 communes)
  { communeName: "Arrah", regionName: "Moronou" },
  { communeName: "Bongouanou", regionName: "Moronou" },
  { communeName: "M'Batto", regionName: "Moronou" },
  { communeName: "M'batto", regionName: "Moronou" },
  { communeName: "Anoumaba", regionName: "Moronou" },

  // Gontougo (7 communes)
  { communeName: "Bondoukou", regionName: "Gontougo" },
  { communeName: "Assuéffry", regionName: "Gontougo" },
  { communeName: "Koun-Fao", regionName: "Gontougo" },
  { communeName: "Sandégué", regionName: "Gontougo" },
  { communeName: "Tanda", regionName: "Gontougo" },
  { communeName: "Transua", regionName: "Gontougo" },
  { communeName: "Kouassi-Datékro", regionName: "Gontougo" },

  // Bounkani (4 communes)
  { communeName: "Bouna", regionName: "Bounkani" },
  { communeName: "Doropo", regionName: "Bounkani" },
  { communeName: "Nassian", regionName: "Bounkani" },
  { communeName: "Tehini", regionName: "Bounkani" },
  { communeName: "Téhini", regionName: "Bounkani" },

  // Gbêkê (7 communes)
  { communeName: "Bouaké", regionName: "Gbêkê" },
  { communeName: "Béoumi", regionName: "Gbêkê" },
  { communeName: "Botro", regionName: "Gbêkê" },
  { communeName: "Sakassou", regionName: "Gbêkê" },
  { communeName: "Bodokro", regionName: "Gbêkê" },
  { communeName: "Brobo", regionName: "Gbêkê" },
  { communeName: "Diabo", regionName: "Gbêkê" },
  { communeName: "Djebonoua", regionName: "Gbêkê" },

  // Bagoué (6 communes)
  { communeName: "Boundiali", regionName: "Bagoué" },
  { communeName: "Kouto", regionName: "Bagoué" },
  { communeName: "Tengréla", regionName: "Bagoué" },
  { communeName: "Gbon", regionName: "Bagoué" },
  { communeName: "Kanakono", regionName: "Bagoué" },
  { communeName: "Kasséré", regionName: "Bagoué" },
  { communeName: "Kolia", regionName: "Bagoué" },

  // Poro (10 communes)
  { communeName: "Korhogo", regionName: "Poro" },
  { communeName: "M'bengué", regionName: "Poro" },
  { communeName: "Dikodougou", regionName: "Poro" },
  { communeName: "Sinématiali", regionName: "Poro" },
  { communeName: "Napié", regionName: "Poro" },
  { communeName: "Guiembé", regionName: "Poro" },
  { communeName: "Karakoro", regionName: "Poro" },
  { communeName: "Komborodougou", regionName: "Poro" },
  { communeName: "Niofoin", regionName: "Poro" },
  { communeName: "Sirasso", regionName: "Poro" },

  // Tchologo (6 communes)
  { communeName: "Ferkessédougou", regionName: "Tchologo" },
  { communeName: "Kong", regionName: "Tchologo" },
  { communeName: "Ouangolodougou", regionName: "Tchologo" },
  { communeName: "Diawala", regionName: "Tchologo" },
  { communeName: "Koumbala", regionName: "Tchologo" },
  { communeName: "Niéllé", regionName: "Tchologo" },

  // Kabadougou (6 communes)
  { communeName: "Odienné", regionName: "Kabadougou" },
  { communeName: "Bako", regionName: "Kabadougou" },
  { communeName: "Madinani", regionName: "Kabadougou" },
  { communeName: "Samatiguila", regionName: "Kabadougou" },
  { communeName: "Seguelon", regionName: "Kabadougou" },
  { communeName: "Séguelon", regionName: "Kabadougou" },
  { communeName: "Dioulatiédougou", regionName: "Kabadougou" },
  { communeName: "Gbéléban", regionName: "Kabadougou" },
  { communeName: "Goulia", regionName: "Kabadougou" },
  { communeName: "Seydougou", regionName: "Kabadougou" },

  // Folon (3 communes)
  { communeName: "Minignan", regionName: "Folon" },
  { communeName: "Kaniasso", regionName: "Folon" },
  { communeName: "Tiénko", regionName: "Folon" },

  // Béré (6 communes)
  { communeName: "Mankono", regionName: "Béré" },
  { communeName: "Dianra", regionName: "Béré" },
  { communeName: "Kounahiri", regionName: "Béré" },
  { communeName: "Kongasso", regionName: "Béré" },
  { communeName: "Koonan", regionName: "Béré" },
  { communeName: "Sarhala", regionName: "Béré" },

  // Worodougou (6 communes)
  { communeName: "Séguéla", regionName: "Worodougou" },
  { communeName: "Kani", regionName: "Worodougou" },
  { communeName: "Dualla", regionName: "Worodougou" },
  { communeName: "Massala", regionName: "Worodougou" },
  { communeName: "Morondo", regionName: "Worodougou" },
  { communeName: "Sifié", regionName: "Worodougou" },
  { communeName: "Worofla", regionName: "Worodougou" },

  // Bafing (5 communes)
  { communeName: "Touba", regionName: "Bafing" },
  { communeName: "Koro", regionName: "Bafing" },
  { communeName: "Ouaninou", regionName: "Bafing" },
  { communeName: "Booko", regionName: "Bafing" },
  { communeName: "Borotou", regionName: "Bafing" },
  { communeName: "Djibrosso", regionName: "Bafing" },
  { communeName: "Guintéguéla", regionName: "Bafing" },

  // Haut-Sassandra (7 communes)
  { communeName: "Daloa", regionName: "Haut-Sassandra" },
  { communeName: "Issia", regionName: "Haut-Sassandra" },
  { communeName: "Vavoua", regionName: "Haut-Sassandra" },
  { communeName: "Zoukougbeu", regionName: "Haut-Sassandra" },
  { communeName: "Bédiala", regionName: "Haut-Sassandra" },
  { communeName: "Gboguhé", regionName: "Haut-Sassandra" },
  { communeName: "Saïoua", regionName: "Haut-Sassandra" },

  // Gôh (5 communes)
  { communeName: "Gagnoa", regionName: "Gôh" },
  { communeName: "Oumé", regionName: "Gôh" },
  { communeName: "Ouragahio", regionName: "Gôh" },
  { communeName: "Diégonéfla", regionName: "Gôh" },
  { communeName: "Guibéroua", regionName: "Gôh" },

  // Lôh-Djiboua (5 communes)
  { communeName: "Divo", regionName: "Lôh-Djiboua" },
  { communeName: "Lakota", regionName: "Lôh-Djiboua" },
  { communeName: "Guitry", regionName: "Lôh-Djiboua" },
  { communeName: "Hiré", regionName: "Lôh-Djiboua" },
  { communeName: "Zikisso", regionName: "Lôh-Djiboua" },
  { communeName: "Didoko", regionName: "Lôh-Djiboua" },

  // San Pedro (4 communes)
  { communeName: "San Pedro", regionName: "San Pedro" },
  { communeName: "San-Pédro", regionName: "San Pedro" },
  { communeName: "Tabou", regionName: "San Pedro" },
  { communeName: "Grabo", regionName: "San Pedro" },
  { communeName: "Grand-Béréby", regionName: "San Pedro" },

  // Gbôklé (2 communes)
  { communeName: "Sassandra", regionName: "Gbôklé" },
  { communeName: "Fresco", regionName: "Gbôklé" },

  // Nawa (5 communes)
  { communeName: "Soubré", regionName: "Nawa" },
  { communeName: "Buyo", regionName: "Nawa" },
  { communeName: "Guéyo", regionName: "Nawa" },
  { communeName: "Méagui", regionName: "Nawa" },
  { communeName: "Grand-Zattry", regionName: "Nawa" },
  { communeName: "Mayo", regionName: "Nawa" },

  // Tonkpi (8 communes)
  { communeName: "Man", regionName: "Tonkpi" },
  { communeName: "Biankouma", regionName: "Tonkpi" },
  { communeName: "Danané", regionName: "Tonkpi" },
  { communeName: "Zouan-Hounien", regionName: "Tonkpi" },
  { communeName: "Sangouiné", regionName: "Tonkpi" },
  { communeName: "Logoualé", regionName: "Tonkpi" },
  { communeName: "Bin-Houyé", regionName: "Tonkpi" },
  { communeName: "Gbonné", regionName: "Tonkpi" },
  { communeName: "Sipilou", regionName: "Tonkpi" },

  // Cavally (4 communes)
  { communeName: "Guiglo", regionName: "Cavally" },
  { communeName: "Bloléquin", regionName: "Cavally" },
  { communeName: "Taï", regionName: "Cavally" },
  { communeName: "Toulepleu", regionName: "Cavally" },

  // Guémon (5 communes)
  { communeName: "Duékoué", regionName: "Guémon" },
  { communeName: "Bangolo", regionName: "Guémon" },
  { communeName: "Facobly", regionName: "Guémon" },
  { communeName: "Kouibly", regionName: "Guémon" },
  { communeName: "Tieny-Seably", regionName: "Guémon" },

  // Marahoué (5 communes)
  { communeName: "Bouaflé", regionName: "Marahoué" },
  { communeName: "Sinfra", regionName: "Marahoué" },
  { communeName: "Zuénoula", regionName: "Marahoué" },
  { communeName: "Bonon", regionName: "Marahoué" },
  { communeName: "Gohitafla", regionName: "Marahoué" },

  // Bélier (5 communes)
  { communeName: "Toumodi", regionName: "Bélier" },
  { communeName: "Didiévi", regionName: "Bélier" },
  { communeName: "Tiébissou", regionName: "Bélier" },
  { communeName: "Djékanou", regionName: "Bélier" },
  { communeName: "Djèkanou", regionName: "Bélier" },
  { communeName: "Kokoumbo", regionName: "Bélier" },
  { communeName: "Tié-N'Diékro", regionName: "Bélier" },

  // N'Zi (3 communes)
  { communeName: "Dimbokro", regionName: "N'Zi" },
  { communeName: "Bocanda", regionName: "N'Zi" },
  { communeName: "Kouassi-Kouassikro", regionName: "N'Zi" },

  // Iffou (4 communes)
  { communeName: "Daoukro", regionName: "Iffou" },
  { communeName: "M'Bahiakro", regionName: "Iffou" },
  { communeName: "M'bahiakro", regionName: "Iffou" },
  { communeName: "Prikro", regionName: "Iffou" },
  { communeName: "Ettrokro", regionName: "Iffou" },
  { communeName: "Ouellé", regionName: "Iffou" },

  // Hambol (4 communes)
  { communeName: "Katiola", regionName: "Hambol" },
  { communeName: "Dabakala", regionName: "Hambol" },
  { communeName: "Niakaramandougou", regionName: "Hambol" },
  { communeName: "Bassawa", regionName: "Hambol" },
  { communeName: "Boniérédougou", regionName: "Hambol" },
  { communeName: "Foumbolo", regionName: "Hambol" },
  { communeName: "Fronan", regionName: "Hambol" },
  { communeName: "Satama-Sokoro", regionName: "Hambol" },
  { communeName: "Satama-Sokoura", regionName: "Hambol" },
  { communeName: "Tafiré", regionName: "Hambol" },
  { communeName: "Tiéningboué", regionName: "Hambol" },

  // Grands Ponts (3 communes)
  { communeName: "Dabou", regionName: "Grands Ponts" },
  { communeName: "Grand-Lahou", regionName: "Grands Ponts" },
  { communeName: "Jacqueville", regionName: "Grands Ponts" }
];
