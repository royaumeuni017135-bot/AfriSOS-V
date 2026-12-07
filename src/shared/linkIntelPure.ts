// Parties pures de la vérification de liens par des sources externes (testables sans réseau).

const SECOND_LEVEL = new Set(['com', 'co', 'org', 'net', 'gouv', 'gov', 'edu', 'ac', 'or', 'go']);

/** Domaine « enregistrable » approximatif : wave-ci.xyz, orange-promo.com, monsite.co.ci… */
export function registrableDomain(host: string): string {
  const parts = String(host || '').toLowerCase().replace(/\.$/, '').split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const last = parts[parts.length - 1];
  const second = parts[parts.length - 2];
  if (last.length === 2 && SECOND_LEVEL.has(second)) return parts.slice(-3).join('.');
  return parts.slice(-2).join('.');
}

export function domainAgeDays(registrationIso: string | null | undefined, nowMs: number): number | null {
  if (!registrationIso) return null;
  const t = Date.parse(registrationIso);
  if (!Number.isFinite(t) || t > nowMs + 86400000) return null;
  return Math.max(0, Math.floor((nowMs - t) / 86400000));
}

export interface IntelSignal { id: string; label: string; weight: number }

/** Un site très récent est un signal d'arnaque courant (les faux sites vivent quelques jours). */
export function signalFromDomainAge(host: string, ageDays: number | null): IntelSignal | null {
  if (ageDays === null) return null;
  if (ageDays < 30) {
    return { id: 'intel_domain_new', label: `Site créé il y a seulement ${ageDays} jour${ageDays > 1 ? 's' : ''} (${host}) : les faux sites sont souvent très récents`, weight: 30 };
  }
  if (ageDays < 90) {
    return { id: 'intel_domain_recent', label: `Site créé il y a moins de 3 mois (${host})`, weight: 12 };
  }
  return null;
}

export type IntelStatus = 'flagged' | 'clean' | 'unavailable';
export interface IntelSource { name: string; status: IntelStatus }

export function registrationDateFromRdap(rdap: any): string | null {
  const events = Array.isArray(rdap?.events) ? rdap.events : [];
  const ev = events.find((e: any) => String(e?.eventAction || '').toLowerCase() === 'registration');
  return ev?.eventDate ? String(ev.eventDate) : null;
}
