// Réglage « envoi des SMS d'alerte » : automatique (SMS de l'application) ou manuel (SMS du téléphone).
// Un seul réglage pour tous les proches, gardé sur cet appareil. Par défaut : automatique.
export type SosSendMode = 'auto' | 'manual';
const KEY = 'afrisos_sos_send_mode';

export function getSosSendMode(): SosSendMode {
  try {
    return localStorage.getItem(KEY) === 'manual' ? 'manual' : 'auto';
  } catch {
    return 'auto';
  }
}

/** Enregistre le réglage sur l'appareil ; sauf `silent`, prévient la synchro du compte (enregistré côté serveur avec les autres réglages). */
export function setSosSendMode(mode: SosSendMode, opts?: { silent?: boolean }): void {
  try {
    localStorage.setItem(KEY, mode === 'manual' ? 'manual' : 'auto');
  } catch {
    /* stockage indisponible : on garde le défaut */
  }
  if (!opts?.silent && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('afrisos:sos-send-mode-changed', { detail: mode }));
    } catch {
      /* ignore */
    }
  }
}

export interface AutoSmsResult {
  ok: boolean;
  message: string;
}

/** Demande au serveur d'envoyer UN SMS d'alerte à UN proche vérifié. Si ça échoue, ok=false : on ouvre alors le SMS du téléphone. */
export async function sendAutoSmsToContact(opts: { contactId: string; sosId?: string; token?: string }): Promise<AutoSmsResult> {
  try {
    const res = await fetch('/api/sos/send-contact-sms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {})
      },
      body: JSON.stringify({ contactId: opts.contactId, sosId: opts.sosId })
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success === true) return { ok: true, message: String(data.message || 'SMS envoyé.') };
    return { ok: false, message: String((data && data.message) || "L'envoi automatique a échoué. Ouverture de ton SMS.") };
  } catch {
    return { ok: false, message: "Pas de connexion. Ouverture de ton SMS." };
  }
}
