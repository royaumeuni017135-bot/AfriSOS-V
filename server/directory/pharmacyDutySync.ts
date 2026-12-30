/**
 * Pharmacies de garde d'Abidjan : lecture de DEUX sites publics, recoupement, puis mise à jour de la garde.
 *
 * Règles de prudence (une fausse « pharmacie de garde » peut envoyer quelqu'un devant une porte fermée) :
 *  - chaque site est lu séparément ; si un site échoue, l'autre suffit ;
 *  - les pharmacies lues sont rapprochées de l'annuaire par téléphone, puis par nom ET commune ;
 *  - si un nom existe dans plusieurs communes et qu'on ne peut pas trancher, on ne marque rien (liste « à vérifier ») ;
 *  - on ne crée une fiche que si le nom contient « pharmacie » et que la commune est connue ;
 *  - en dessous de MIN_MERGED pharmacies reconnues, on n'applique rien (page changée, bloquée, vide…).
 */
import { sanitizeDirectoryInput, normName, ABIDJAN_COMMUNES, COMMUNE_CENTERS } from "../../src/shared/directory";

export interface DutyRow {
  name: string;
  phone: string;
  address: string;
  commune?: string;
  canCreate: boolean;
  sources: string[];
}

export const MIN_MERGED = 20;
/** Plafond de fiches créées en une nuit : au-delà, c'est probablement une page mal lue. */
const MAX_CREATE = 10;

const NOISE = new Set(["call", "appeler", "itinéraire", "itineraire", "pharmacies", "pharmacie", "publicité", "publicite", "voir", "télécharger", "installer", "x"]);

export const matchKey = (name: string) =>
  normName(String(name || "").replace(/\([^)]*\)/g, " ").replace(/\b(sarlu?|s\.a\.r\.l\.?|grande?|gde|nouvelle|nvlle|nlle)\b/gi, " "));

const strip = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Commune d'Abidjan d'après un titre de rubrique (« Abidjan Port Bouet / Vridi », « ABOBO 15 »…). */
export function communeFromLabel(label: string): string | undefined {
  const t = strip(label);
  if (/port\s*-?\s*bou[eë]t|adjouffou|vridi/.test(t)) return "port_bouet";
  if (/abobodoume|locodjoro/.test(t)) return undefined; // à cheval sur Yopougon et Attécoubé : on ne devine pas
  if (/abobo/.test(t)) return "abobo";
  if (/adjame|williamsville/.test(t)) return "adjame";
  if (/attecoube/.test(t)) return "attecoube";
  if (/cocody|riviera|plateaux|\bii plateau|angre|deux plateaux/.test(t)) return "cocody";
  if (/koumassi/.test(t)) return "koumassi";
  if (/marcory/.test(t)) return "marcory";
  if (/treichville/.test(t)) return "treichville";
  if (/yopougon/.test(t)) return "yopougon";
  if (/bingerville/.test(t)) return "bingerville";
  if (/anyama/.test(t)) return "anyama";
  if (/songon/.test(t)) return "songon";
  if (/\bplateau\b/.test(t)) return "plateau";
  return undefined;
}

/** Vrai si le titre désigne la zone d'Abidjan (commune connue, ou « Abidjan » seul, ou Abobodoumé). */
export function isAbidjanAreaLabel(label: string): boolean {
  const t = strip(label);
  return !!communeFromLabel(label) || /^\s*abidjan\b/.test(t) || /abobodoume|locodjoro/.test(t);
}

const MONTHS: Record<string, number> = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };

/** « Période du 26 décembre 2026 au 1 janvier 2027 » → date de fin AAAA-MM-JJ (ou "" si absente). */
export function parsePeriodEnd(text: string): string {
  const t = strip(text).replace(/\s+/g, " ");
  const m = t.match(/du\s+\d{1,2}\s*(?:er)?\s+[a-z]+\s+\d{4}\s+au\s+(\d{1,2})\s*(?:er)?\s+([a-z]+)\s+(\d{4})/);
  if (!m) return "";
  const mo = MONTHS[m[2]];
  if (!mo) return "";
  const d = Number(m[1]);
  if (d < 1 || d > 31) return "";
  return `${m[3]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function decodeEntities(s: string): string {
  const named: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', apos: "'", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", acirc: "â", ccedil: "ç", ocirc: "ô", ucirc: "û", icirc: "î", euml: "ë", iuml: "ï", Eacute: "É", Egrave: "È", rsquo: "’", lsquo: "‘", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—" };
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return " "; } })
    .replace(/&#(\d+);/g, (_m, d) => { try { return String.fromCodePoint(Number(d)); } catch { return " "; } })
    .replace(/&([a-zA-Z]+);/g, (m, n) => (n in named ? named[n] : m));
}

/** Page HTML → lignes de texte. Les titres sont repérés par « #H# », les liens téléphone par « TELHREF ». */
export function htmlToLines(html: string): string[] {
  let h = String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<a\b[^>]*href=["']tel:([^"']+)["'][^>]*>/gi, (_m, t) => `\nTELHREF ${t}\n`)
    .replace(/<h[1-4]\b[^>]*>/gi, "\n#H# ")
    .replace(/<\/h[1-4]\s*>/gi, "\n")
    .replace(/<\/?(?:b|strong|i|em|span|font|u|small)\b[^>]*>/gi, "")
    .replace(/<[^>]+>/g, "\n");
  h = decodeEntities(h);
  const raw = h.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "#H#") { if (i + 1 < raw.length && !raw[i + 1].startsWith("#H#")) { out.push(`#H# ${raw[i + 1]}`); i++; } continue; }
    out.push(raw[i]);
  }
  return out;
}

const isPhoneLine = (l: string) => /^[\d+\s./-]+$/.test(l) && l.replace(/\D/g, "").length >= 8 && l.replace(/\D/g, "").length <= 24;
const isTelHref = (l: string) => l.startsWith("TELHREF ");
const isHeading = (l: string) => l.startsWith("#H# ");
const isNoise = (l: string) => NOISE.has(l.toLowerCase());
/** « Abidjan - près du phare » : ligne de localisation d'abidjan.net. */
const LOCATION_RE = /^(abidjan|bingerville|anyama|songon)[^-]{0,40}\s-\s+\S/i;
/** Titre « ABOBO 15 » (nom en majuscules suivi du nombre de pharmacies) quand le site n'utilise pas de vraie balise de titre. */
const CAPS_HEADING_RE = /^([A-ZÀ-ÝÉÈ][A-ZÀ-ÝÉÈ .'\/-]*(?:\s\d{1,2})?)\s\d{1,3}$/;

export function phoneTails(s: string): string[] {
  const out: string[] = [];
  for (const part of String(s || "").split(/[\/,;]|\s-\s|\s{2,}/)) {
    const d = part.replace(/\D/g, "");
    if (d.length >= 8) out.push(d.slice(-8));
  }
  const all = String(s || "").replace(/\D/g, "");
  if (!out.length && all.length >= 8 && all.length <= 12) out.push(all.slice(-8));
  return out;
}

/**
 * Extrait les pharmacies d'une page. `areaOnly` : ne garde que les rubriques de la zone d'Abidjan (abidjan.net liste tout le pays).
 * `assumeAbidjan` : la page entière est celle d'Abidjan (annuaireci), toutes les rubriques comptent.
 */
export function extractDutyRows(lines: string[], opts: { source: string; assumeAbidjan: boolean }): DutyRow[] {
  // Un nom de pharmacie écrit dans une balise de titre reste un nom, pas une rubrique.
  lines = lines.map((l) => (l.startsWith("#H# ") && /pharmacie/i.test(l) && !/pharmacies/i.test(l) ? l.slice(4).trim() : l));
  const rows: DutyRow[] = [];
  let heading = "";
  let headingOk = opts.assumeAbidjan;
  const isNameLine = (l: string) => l.length >= 4 && l.length <= 90 && /pharmacie/i.test(l) && !/pharmacies|\bgarde\b|trouvez|proche|recherch|annuaire|contact|liste\b|\?/i.test(l) && !isNoise(l) && !isHeading(l) && !isTelHref(l) && !isPhoneLine(l);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (isHeading(line)) {
      heading = line.slice(4).trim();
      if (!opts.assumeAbidjan) headingOk = isAbidjanAreaLabel(heading);
      continue;
    }
    const caps = CAPS_HEADING_RE.exec(line);
    if (caps && !/pharmacie/i.test(line) && communeFromLabel(caps[1])) { heading = caps[1]; if (!opts.assumeAbidjan) headingOk = true; continue; }
    if (!headingOk) continue;

    let name = "";
    let canCreate = false;
    let from = i + 1;
    if (isNameLine(line)) {
      name = line; canCreate = true;
    } else if (LOCATION_RE.test(line) && i > 0) {
      // Nom sans le mot « pharmacie » (ex. « STE ANNE D'ABATTA ») : c'est la ligne juste avant la localisation.
      let k = i - 1;
      while (k >= 0 && (isNoise(lines[k]) || isTelHref(lines[k]))) k--;
      const prev = k >= 0 ? lines[k] : "";
      if (prev && prev.length >= 3 && prev.length <= 70 && !isHeading(prev) && !isPhoneLine(prev) && !LOCATION_RE.test(prev) && !/pharmacies/i.test(prev) && !/pharmacie/i.test(prev) && rows[rows.length - 1]?.name !== prev) {
        name = prev; canCreate = false; from = i; // la ligne courante est l'adresse
      }
    }
    if (!name) continue;

    const phones: string[] = [];
    const addr: string[] = [];
    let sawLoc = false;
    for (let j = from; j <= Math.min(from + 8, lines.length - 1); j++) {
      const c = lines[j];
      if (isHeading(c)) break;
      if (isNameLine(c) && j !== from - 1) break;
      if (j > from && LOCATION_RE.test(c) && addr.length) {
        // deuxième localisation : probablement l'entrée suivante sans « pharmacie » dans son nom
        if (!/^(pharmacies|itin)/i.test(lines[j - 1] || "") && !isNoise(lines[j - 1] || "") && !isTelHref(lines[j - 1] || "") && !isPhoneLine(lines[j - 1] || "")) break;
      }
      if (!isTelHref(c) && !isNoise(c) && !isPhoneLine(c) && j > from) {
        // Une ligne suivie d'une ligne de localisation est le nom de l'entrée suivante.
        let k = j + 1;
        while (k < lines.length && (isNoise(lines[k]) || isTelHref(lines[k]))) k++;
        if (k < lines.length && LOCATION_RE.test(lines[k]) && !LOCATION_RE.test(c)) break;
      }
      if (isTelHref(c)) { phones.push(c.slice(8).trim()); continue; }
      if (isNoise(c)) continue;
      if (isPhoneLine(c)) { phones.push(c); continue; }
      if (CAPS_HEADING_RE.test(c) && communeFromLabel(c)) break;
      if (LOCATION_RE.test(c)) sawLoc = true;
      if (c.length <= 160) addr.push(c.replace(LOCATION_RE.test(c) ? /^[^-]+\s-\s+/ : /^$/, ""));
    }
    // Site national : une entrée dont la localisation ne commence pas par Abidjan/Anyama/Bingerville/Songon n'est pas retenue.
    if (!opts.assumeAbidjan && !sawLoc) continue;
    const commune = communeFromLabel(heading) || communeFromLabel(name);
    const phone = phones.find((p) => phoneTails(p).length) || "";
    rows.push({ name: name.replace(/\s+/g, " ").slice(0, 100), phone: phone.replace(/^\+?225\s*/, "").slice(0, 40), address: addr.slice(0, 2).join(", ").slice(0, 160), commune, canCreate, sources: [opts.source] });
  }
  return rows;
}

/** Fusionne les pharmacies lues sur plusieurs sites (même téléphone, ou même nom sans commune contradictoire). */
export function mergeDutyRows(all: DutyRow[]): DutyRow[] {
  const out: DutyRow[] = [];
  for (const r of all) {
    const rTails = phoneTails(r.phone);
    const hit = out.find((o) => {
      if (o.commune && r.commune && o.commune !== r.commune) return false;
      if (rTails.length && phoneTails(o.phone).some((t) => rTails.includes(t))) return true;
      return matchKey(o.name) === matchKey(r.name) && matchKey(r.name).length >= 4;
    });
    if (hit) {
      for (const s of r.sources) if (!hit.sources.includes(s)) hit.sources.push(s);
      hit.commune = hit.commune || r.commune;
      hit.phone = hit.phone || r.phone;
      hit.address = hit.address || r.address;
      hit.canCreate = hit.canCreate || r.canCreate;
    } else out.push({ ...r, sources: [...r.sources] });
  }
  return out;
}

const km = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const dLat = (bLat - aLat) * Math.PI / 180, dLon = (bLng - aLng) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

export interface DutyDoc { id: string; data: any }

/** Trouve la fiche de l'annuaire qui correspond à une pharmacie lue, ou dit pourquoi on ne tranche pas. */
export function matchDutyRow(row: DutyRow, docs: DutyDoc[]): { kind: "match"; doc: DutyDoc } | { kind: "none" } | { kind: "ambiguous" } {
  const rTails = phoneTails(row.phone);
  const conflicts = (e: any) => !!(e.commune && row.commune && e.commune !== row.commune);
  // 1) Téléphone identique (preuve la plus forte), sauf si les communes se contredisent.
  if (rTails.length) {
    const byPhone = docs.filter((d) => !conflicts(d.data) && phoneTails(String(d.data.phone || "")).some((t) => rTails.includes(t)));
    if (byPhone.length === 1) return { kind: "match", doc: byPhone[0] };
  }
  // 2) Même nom, en écartant les fiches clairement situées ailleurs.
  const key = matchKey(row.name);
  if (key.length < 4) return { kind: "none" };
  // Sans commune connue, seul le téléphone peut prouver qu'il s'agit de la bonne fiche.
  if (!row.commune) return docs.some((d) => matchKey(d.data.name) === key) ? { kind: "ambiguous" } : { kind: "none" };
  const nearestCommune = (e: any): string | undefined => {
    let best: string | undefined; let bd = 1e9;
    for (const [c, ctr] of Object.entries(COMMUNE_CENTERS)) { const d = km(e.lat, e.lng, ctr[0], ctr[1]); if (d < bd) { bd = d; best = c; } }
    return best;
  };
  const hasPos = (e: any) => typeof e.lat === "number" && typeof e.lng === "number";
  const nameCand = docs.filter((d) => {
    const e = d.data;
    if (matchKey(e.name) !== key || conflicts(e)) return false;
    // Même nom mais position loin de la commune : c'est une autre pharmacie.
    if (row.commune && !e.commune && hasPos(e) && COMMUNE_CENTERS[row.commune] && km(e.lat, e.lng, COMMUNE_CENTERS[row.commune][0], COMMUNE_CENTERS[row.commune][1]) > 15) return false;
    return true;
  });
  if (!nameCand.length) return { kind: "none" };
  // Une fiche sans commune mais dont la position est plus proche d'une autre commune n'est pas retenue (mais on ne crée pas de doublon : on laisse « à vérifier »).
  const good = row.commune ? nameCand.filter((d) => d.data.commune === row.commune || (!d.data.commune && (!hasPos(d.data) || nearestCommune(d.data) === row.commune))) : nameCand;
  if (!good.length) return { kind: "ambiguous" };
  const strong = row.commune ? good.filter((d) => d.data.commune === row.commune) : [];
  if (strong.length === 1) return { kind: "match", doc: strong[0] };
  if (strong.length > 1) return { kind: "ambiguous" };
  if (good.length === 1) return { kind: "match", doc: good[0] };
  return { kind: "ambiguous" };
}

export interface DutyPlan {
  update: Array<{ id: string; keepManual?: boolean; fill: { phone?: string; address?: string } }>;
  create: Array<{ row: DutyRow }>;
  skipped: string[];
  clear: string[];
}

/** Décide, sans rien écrire, quelles fiches passent « de garde », lesquelles sont créées, lesquelles sont ignorées, lesquelles s'éteignent. */
export function planDuty(rows: DutyRow[], docs: DutyDoc[], today: string, opts: { bothReadable: boolean } = { bothReadable: false }): DutyPlan {
  const plan: DutyPlan = { update: [], create: [], skipped: [], clear: [] };
  const touched = new Set<string>();
  for (const r of rows) {
    const m = matchDutyRow(r, docs);
    if (m.kind === "match") {
      if (m.doc.data.active === false) { plan.skipped.push(`${r.name} (fiche désactivée)`); continue; }
      if (touched.has(m.doc.id)) { plan.skipped.push(`${r.name} (même fiche que ${m.doc.data.name})`); continue; }
      touched.add(m.doc.id);
      const e = m.doc.data;
      // Garde saisie à la main plus longue que celle du site : on ne la raccourcit pas.
      const keepManual = e.onDuty === true && !String(e.updatedBy || "").startsWith("auto") && !!e.dutyUntil && e.dutyUntil > today;
      plan.update.push({ id: m.doc.id, keepManual, fill: { ...(!e.phone && r.phone ? { phone: r.phone } : {}), ...(!e.address && r.address ? { address: r.address } : {}) } });
    } else if (m.kind === "ambiguous") {
      plan.skipped.push(`${r.name}${r.commune ? ` (${r.commune})` : ""}`);
    } else if (r.canCreate && r.commune && (r.sources.length > 1 || !opts.bothReadable) && plan.create.length < MAX_CREATE) {
      plan.create.push({ row: r });
    } else {
      plan.skipped.push(`${r.name}${r.commune ? ` (${r.commune})` : " (commune inconnue)"}`);
    }
  }
  for (const d of docs) {
    const e = d.data;
    if (e.onDuty === true && !touched.has(d.id)) {
      const auto = String(e.updatedBy || "").startsWith("auto");
      if (auto || !e.dutyUntil || e.dutyUntil < today) plan.clear.push(d.id);
    }
  }
  return plan;
}

export interface DutySyncDeps {
  getAdminDb: () => any;
  fetchImpl?: typeof fetch;
  collection: string;
  clearCache: () => void;
}

export const DUTY_SOURCES = [
  { label: "annuaireci.com", url: "https://annuaireci.com/pharmacies-de-garde/abidjan/", assumeAbidjan: true },
  { label: "business.abidjan.net", url: "https://business.abidjan.net/pharmacies-de-garde", assumeAbidjan: false },
];

export interface DutySyncResult {
  success: boolean;
  rowsFound: number;
  source: string;
  bothSources: number;
  created: number;
  updated: number;
  cleared: number;
  skipped: string[];
  dutyUntil: string;
  error?: string;
  sourceErrors: string[];
}

async function fetchPage(url: string, fetchImpl: typeof fetch): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36", "Accept-Language": "fr-FR,fr;q=0.9" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally { clearTimeout(timeout); }
}

export async function syncDutyPharmacies(deps: DutySyncDeps): Promise<DutySyncResult> {
  const db = deps.getAdminDb();
  const empty: DutySyncResult = { success: false, rowsFound: 0, source: "", bothSources: 0, created: 0, updated: 0, cleared: 0, skipped: [], dutyUntil: "", sourceErrors: [] };
  if (!db) return { ...empty, error: "Base de données indisponible." };
  const fetchImpl = deps.fetchImpl || fetch;
  const todayStr = new Date().toISOString().slice(0, 10);

  const all: DutyRow[] = [];
  const okSources: string[] = [];
  const sourceErrors: string[] = [];
  let periodEnd = "";
  for (const s of DUTY_SOURCES) {
    try {
      const html = await fetchPage(s.url, fetchImpl);
      const lines = htmlToLines(html);
      const rows = extractDutyRows(lines, { source: s.label, assumeAbidjan: s.assumeAbidjan });
      if (rows.length < 5) { sourceErrors.push(`${s.label} : seulement ${rows.length} pharmacie(s) reconnue(s) (page changée, bloquée ou vide).`); continue; }
      const pe = parsePeriodEnd(lines.join(" "));
      if (pe && pe < todayStr) { sourceErrors.push(`${s.label} : liste périmée (période finie le ${pe}).`); continue; }
      okSources.push(s.label);
      all.push(...rows);
      if (pe && pe > periodEnd) periodEnd = pe;
    } catch (e: any) {
      sourceErrors.push(`${s.label} : ${e?.name === "AbortError" ? "délai dépassé" : (e?.message || "échec de lecture")}`);
    }
  }
  if (!okSources.length) return { ...empty, sourceErrors, error: sourceErrors.join(" | ") || "Aucun site lisible." };

  const merged = mergeDutyRows(all);
  if (merged.length < MIN_MERGED) {
    return { ...empty, source: okSources.join(" + "), rowsFound: merged.length, sourceErrors, error: `Seulement ${merged.length} pharmacie(s) reconnue(s) (minimum ${MIN_MERGED}) : rien n'a été changé.` };
  }
  try {
    const last = await db.collection("systemStatus").doc("pharmacyAutoFetchStatus").get();
    const lastRows = Number(last?.data?.()?.lastRowsFound || 0);
    if (lastRows >= 40 && merged.length < lastRows * 0.5) {
      return { ...empty, source: okSources.join(" + "), rowsFound: merged.length, sourceErrors, error: `Seulement ${merged.length} pharmacie(s) reconnue(s) contre ${lastRows} la dernière fois : rien n'a été changé (page probablement mal lue).` };
    }
  } catch { /* pas de statut précédent : on continue */ }
  const bothSources = merged.filter((r) => r.sources.length > 1).length;

  // Fin de garde : date de fin affichée par le site si elle est proche, sinon aujourd'hui (la tâche repasse chaque nuit).
  const maxEnd = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const dutyUntil = periodEnd && periodEnd >= todayStr && periodEnd <= maxEnd ? periodEnd : todayStr;

  const areaIds = new Set<string>(["abidjan", ...ABIDJAN_COMMUNES.map((c) => c.id)]);
  const snap = await db.collection(deps.collection).where("category", "==", "pharmacie").limit(4000).get();
  const docs: DutyDoc[] = snap.docs.filter((d: any) => areaIds.has(d.data().cityId)).map((d: any) => ({ id: d.id, data: d.data() }));
  const refById = new Map<string, any>();
  snap.docs.forEach((d: any) => refById.set(d.id, d.ref));

  const plan = planDuty(merged, docs, todayStr, { bothReadable: okSources.length > 1 });
  const nowIso = new Date().toISOString();
  let batch = db.batch(); let ops = 0;
  const flush = async () => { if (ops) { await batch.commit(); batch = db.batch(); ops = 0; } };
  const put = async (ref: any, data: any) => { batch.set(ref, data, { merge: true }); if (++ops >= 400) await flush(); };

  for (const u of plan.update) {
    await put(refById.get(u.id), u.keepManual ? { onDuty: true, ...u.fill, updatedAt: nowIso } : { onDuty: true, dutyUntil, active: true, ...u.fill, updatedAt: nowIso, updatedBy: "auto-fetch" });
  }
  let created = 0;
  for (const c of plan.create) {
    const p = sanitizeDirectoryInput({ cityId: "abidjan", category: "pharmacie", name: c.row.name, phone: c.row.phone, address: c.row.address, onDuty: true, dutyUntil, active: true });
    if (!p.ok) { plan.skipped.push(c.row.name); continue; }
    await put(db.collection(deps.collection).doc(), { ...p.value, commune: c.row.commune, source: "garde-auto", createdAt: nowIso, updatedAt: nowIso, updatedBy: "auto-fetch" });
    created++;
  }
  for (const id of plan.clear) await put(refById.get(id), { onDuty: false, updatedAt: nowIso, updatedBy: "auto-fetch" });
  await flush();
  deps.clearCache();

  return { success: true, rowsFound: merged.length, source: okSources.join(" + "), bothSources, created, updated: plan.update.length, cleared: plan.clear.length, skipped: plan.skipped.slice(0, 40), dutyUntil, sourceErrors };
}
