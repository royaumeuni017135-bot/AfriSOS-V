import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Monitor, Smartphone, Tablet, Trash2 } from 'lucide-react';
import { auth } from '../../config/firebase';
import { PushNotificationService } from '../../services/PushNotificationService';

interface DeviceRow {
  id: string;
  updatedAt: string;
  userAgent: string;
}

/** Nom lisible d'un appareil à partir de son « user agent » (ex : « Chrome · Android »). */
export function describeDevice(ua: string): { name: string; kind: 'phone' | 'tablet' | 'computer' } {
  const s = ua || '';
  const os = /Android/i.test(s) ? 'Android'
    : /iPhone|iPad|iPod/i.test(s) ? 'iPhone / iPad'
    : /Windows/i.test(s) ? 'Windows'
    : /Mac OS X|Macintosh/i.test(s) ? 'Mac'
    : /Linux/i.test(s) ? 'Linux'
    : '';
  const browser = /SamsungBrowser/i.test(s) ? 'Samsung Internet'
    : /Edg\//i.test(s) ? 'Edge'
    : /OPR\/|Opera/i.test(s) ? 'Opera'
    : /Firefox|FxiOS/i.test(s) ? 'Firefox'
    : /Chrome|CriOS/i.test(s) ? 'Chrome'
    : /Safari/i.test(s) ? 'Safari'
    : '';
  const kind = /iPad|Tablet/i.test(s) ? 'tablet'
    : /Android|iPhone|iPod|Mobile/i.test(s) ? 'phone'
    : 'computer';
  const name = [browser, os].filter(Boolean).join(' · ') || 'Appareil';
  return { name, kind };
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function formatSeen(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * « Mes appareils » : les appareils qui reçoivent les notifications de ce compte.
 * Chaque utilisateur ne voit et ne retire que les siens. Retirer un appareil arrête ses notifications.
 */
export const MyDevicesList: React.FC<{ tone?: 'auto' | 'dark' }> = ({ tone = 'auto' }) => {
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [thisId, setThisId] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const dark = tone === 'dark';
  const cTitle = dark ? 'text-gray-200' : 'text-gray-200 light:text-[#171513]';
  const cSub = dark ? 'text-gray-400' : 'text-gray-400 light:text-[#57524D]';
  const cCard = dark ? 'border-white/10 bg-white/[0.03]' : 'border-gray-800/50 light:border-[#E5E0D5] bg-white/[0.03] light:bg-white';

  const load = useCallback(async () => {
    setError('');
    try {
      const u = auth?.currentUser;
      if (!u) { setDevices([]); return; }
      const token = await u.getIdToken();
      const res = await fetch('/api/notifications/my-devices', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Erreur');
      setDevices(Array.isArray(data.devices) ? data.devices : []);
    } catch {
      setError('Impossible de charger la liste pour le moment.');
      setDevices((cur) => cur ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
    (async () => {
      try {
        const status = await PushNotificationService.getPushStatus();
        if (status.subscriptionEndpoint) setThisId(await sha256Hex(status.subscriptionEndpoint));
      } catch { /* on ne sait pas lequel est cet appareil : aucun marquage */ }
    })();
  }, [load]);

  const remove = useCallback(async (id: string) => {
    if (!window.confirm('Retirer cet appareil ? Il ne recevra plus tes notifications.')) return;
    setBusyId(id);
    try {
      const u = auth?.currentUser;
      if (!u) return;
      const token = await u.getIdToken();
      await fetch(`/api/notifications/devices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      await load();
    } finally {
      setBusyId('');
    }
  }, [load]);

  return (
    <div className="space-y-2" data-testid="my-devices">
      <p className={`text-[11px] leading-snug ${cSub}`}>
        Chaque appareil ci-dessous reçoit tes notifications. Retire ceux que tu n'utilises plus.
      </p>
      {devices === null ? (
        <p className={`text-[12px] ${cSub} flex items-center gap-1.5`}><Loader2 className="w-3.5 h-3.5 animate-spin" /> Chargement…</p>
      ) : devices.length === 0 ? (
        <p className={`text-[12px] ${cSub}`}>Aucun appareil n'est inscrit aux notifications. Active-les sur cet appareil pour qu'il apparaisse ici.</p>
      ) : (
        devices.map((d) => {
          const info = describeDevice(d.userAgent);
          const Icon = info.kind === 'computer' ? Monitor : info.kind === 'tablet' ? Tablet : Smartphone;
          const isThis = Boolean(thisId) && d.id === thisId;
          return (
            <div key={d.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${cCard}`}>
              <span className="shrink-0 w-9 h-9 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-[13px] font-semibold truncate ${cTitle}`}>
                  {info.name}
                  {isThis && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">Cet appareil</span>}
                </p>
                {d.updatedAt && <p className={`text-[11px] ${cSub}`}>Inscrit le {formatSeen(d.updatedAt)}</p>}
              </div>
              <button
                type="button"
                onClick={() => remove(d.id)}
                disabled={busyId === d.id}
                aria-label={`Retirer l'appareil ${info.name}`}
                className="shrink-0 w-10 h-10 rounded-lg border border-red-500/40 text-red-400 flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                {busyId === d.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              </button>
            </div>
          );
        })
      )}
      {error && <p className="text-[11px] text-red-400">{error}</p>}
    </div>
  );
};
