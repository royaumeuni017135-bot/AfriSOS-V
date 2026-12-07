import {
  registrableDomain, domainAgeDays, signalFromDomainAge, registrationDateFromRdap,
  type IntelSignal, type IntelSource
} from "../../src/shared/linkIntelPure";
import { hostnameOf, OFFICIAL_DOMAINS } from "../../src/shared/scamEngine";

/**
 * Vérification de liens par des sources externes. Chaque source est facultative :
 * - Google Safe Browsing : variable d'environnement GOOGLE_SAFE_BROWSING_API_KEY
 * - URLhaus (abuse.ch)    : variable d'environnement URLHAUS_AUTH_KEY
 * - Âge du domaine (RDAP) : aucune clé
 * Si une source ne répond pas, le moteur de règles continue seul (jamais de blocage).
 */

const TIMEOUT_MS = 2500;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: { signals: IntelSignal[]; sources: IntelSource[] } }>();

async function fetchJson(url: string, init: RequestInit = {}): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function isOfficial(host: string): boolean {
  return OFFICIAL_DOMAINS.some(d => host === d || host.endsWith("." + d));
}

async function safeBrowsing(urls: string[]): Promise<IntelSource & { flaggedUrls: string[] }> {
  const key = process.env.GOOGLE_SAFE_BROWSING_API_KEY;
  if (!key) return { name: "Google Safe Browsing", status: "unavailable", flaggedUrls: [] };
  try {
    const data = await fetchJson(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client: { clientId: "afrisos", clientVersion: "1.0" },
        threatInfo: {
          threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
          platformTypes: ["ANY_PLATFORM"],
          threatEntryTypes: ["URL"],
          threatEntries: urls.map(u => ({ url: /^https?:\/\//i.test(u) ? u : `http://${u}` })),
        },
      }),
    });
    const matches: any[] = Array.isArray(data?.matches) ? data.matches : [];
    const flaggedUrls = matches.map(m => String(m?.threat?.url || ""));
    return { name: "Google Safe Browsing", status: matches.length > 0 ? "flagged" : "clean", flaggedUrls };
  } catch {
    return { name: "Google Safe Browsing", status: "unavailable", flaggedUrls: [] };
  }
}

async function urlhaus(urls: string[]): Promise<IntelSource> {
  const key = process.env.URLHAUS_AUTH_KEY;
  if (!key) return { name: "URLhaus", status: "unavailable" };
  try {
    let flagged = false;
    for (const u of urls.slice(0, 3)) {
      const data = await fetchJson("https://urlhaus-api.abuse.ch/v1/url/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "Auth-Key": key },
        body: `url=${encodeURIComponent(/^https?:\/\//i.test(u) ? u : `http://${u}`)}`,
      });
      if (data?.query_status === "ok") flagged = true;
    }
    return { name: "URLhaus", status: flagged ? "flagged" : "clean" };
  } catch {
    return { name: "URLhaus", status: "unavailable" };
  }
}

async function domainAge(hosts: string[]): Promise<{ source: IntelSource; signals: IntelSignal[] }> {
  const signals: IntelSignal[] = [];
  let answered = false;
  for (const host of hosts.slice(0, 2)) {
    try {
      const data = await fetchJson(`https://rdap.org/domain/${encodeURIComponent(registrableDomain(host))}`, { headers: { Accept: "application/rdap+json" } });
      answered = true;
      const sig = signalFromDomainAge(host, domainAgeDays(registrationDateFromRdap(data), Date.now()));
      if (sig && !signals.some(s => s.id === sig.id)) signals.push(sig);
    } catch {
      /* ce domaine n'a pas pu être consulté */
    }
  }
  return { source: { name: "Âge du site (RDAP)", status: answered ? (signals.length > 0 ? "flagged" : "clean") : "unavailable" }, signals };
}

export async function checkLinkIntel(urls: string[]): Promise<{ signals: IntelSignal[]; sources: IntelSource[] }> {
  const targets = urls.filter(u => { const h = hostnameOf(u); return h && !isOfficial(h); }).slice(0, 3);
  if (targets.length === 0) return { signals: [], sources: [] };
  const cacheKey = targets.join("|");
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const hosts = targets.map(hostnameOf);
  const [sb, uh, age] = await Promise.all([safeBrowsing(targets), urlhaus(targets), domainAge(hosts)]);
  const signals: IntelSignal[] = [...age.signals];
  if (sb.status === "flagged") signals.push({ id: "intel_safebrowsing", label: "Google Safe Browsing signale ce lien comme dangereux (hameçonnage ou logiciel malveillant)", weight: 70 });
  if (uh.status === "flagged") signals.push({ id: "intel_urlhaus", label: "Ce lien figure dans la liste de liens malveillants URLhaus", weight: 70 });
  const sources: IntelSource[] = [sb, uh, age.source].map(s => ({ name: s.name, status: s.status }));
  const value = { signals, sources };
  // On ne met en cache que si au moins une source a répondu
  if (sources.some(s => s.status !== "unavailable")) {
    if (cache.size > 500) cache.clear();
    cache.set(cacheKey, { at: Date.now(), value });
  }
  return value;
}
