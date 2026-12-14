import React, { useEffect, useRef, useState } from 'react';
import { Music2, Play, Trash2, Upload } from 'lucide-react';
import {
  SOUND_SLOTS,
  MAX_SOUND_FILE_BYTES,
  SoundsMap,
  subscribeNotificationSounds,
  saveNotificationSound,
  previewSound,
  safeSoundData
} from '../../services/notificationSoundService';

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Fichier illisible.'));
    r.readAsDataURL(file);
  });
}

/** Fiche Fondateur : ajouter, écouter et retirer les sons de notification (vide au départ). */
export const NotificationSoundsCard: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [sounds, setSounds] = useState<SoundsMap>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => subscribeNotificationSounds(setSounds), []);

  const pick = async (slotId: string, file?: File | null) => {
    setErr('');
    if (!file) return;
    if (!/^audio\//.test(file.type)) { setErr('Choisis un fichier son (MP3, OGG, WAV, M4A).'); return; }
    if (file.size > MAX_SOUND_FILE_BYTES) {
      setErr(`Fichier trop lourd (${Math.round(file.size / 1024)} Ko). Maximum ${Math.round(MAX_SOUND_FILE_BYTES / 1024)} Ko, soit environ 8 secondes en MP3.`);
      return;
    }
    setBusy(slotId);
    try {
      const data = await readAsDataUrl(file);
      if (!safeSoundData(data)) throw new Error('Format ou taille non accepté.');
      await saveNotificationSound(slotId, data);
      onNotify?.('Son enregistré.');
    } catch (e: any) {
      setErr(e?.message || 'Enregistrement impossible.');
    } finally {
      setBusy(null);
      const el = inputs.current[slotId];
      if (el) el.value = '';
    }
  };

  const remove = async (slotId: string) => {
    if (!window.confirm('Retirer ce son ?')) return;
    setBusy(slotId); setErr('');
    try { await saveNotificationSound(slotId, ''); onNotify?.('Son retiré.'); }
    catch (e: any) { setErr(e?.message || 'Suppression impossible.'); }
    finally { setBusy(null); }
  };

  return (
    <div data-testid="notification-sounds-card" className="p-4 rounded-3xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0D14] space-y-3">
      <div className="flex items-center gap-2">
        <Music2 className="w-5 h-5 text-[#A98720] dark:text-[#D4AF37]" />
        <h3 className="text-[14px] font-black text-[#171513] dark:text-white">Sons de notification</h3>
      </div>
      <p className="text-[12px] leading-snug text-[#57524D] dark:text-gray-400">
        Les emplacements sont vides : ajoute tes fichiers (maximum {Math.round(MAX_SOUND_FILE_BYTES / 1024)} Ko chacun, environ 8 secondes). Ils sont joués quand l'application est ouverte. Téléphone verrouillé, c'est le son du téléphone qui joue.
      </p>
      <p className="text-[12px] leading-snug text-[#57524D] dark:text-gray-400">
        Pour les ouvrir aux utilisateurs : Centre de déploiement, « Paramètres — Sons de notification », puis Actif et visible. Tant que ce n'est pas fait, toi seul le vois dans les Paramètres.
      </p>
      {err && <p role="alert" className="text-[12px] font-bold text-red-600 dark:text-red-400">{err}</p>}
      <div className="space-y-2">
        {SOUND_SLOTS.map((slot) => {
          const has = Boolean(sounds[slot.id]);
          return (
            <div key={slot.id} data-testid={`sound-slot-${slot.id}`} className="p-3 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-black/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#171513] dark:text-white truncate">{slot.label}</p>
                  <p className="text-[12px] text-[#57524D] dark:text-gray-400">{has ? 'Son ajouté' : 'Vide'}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {has && (
                    <button type="button" onClick={() => previewSound(sounds[slot.id])} className="min-h-[44px] min-w-[44px] rounded-xl bg-[#D4AF37] text-black flex items-center justify-center cursor-pointer" title="Écouter">
                      <Play className="w-4 h-4" />
                    </button>
                  )}
                  <button type="button" disabled={busy === slot.id} onClick={() => inputs.current[slot.id]?.click()} className="min-h-[44px] px-3 rounded-xl border border-[#D4AF37]/60 text-[#8A6A12] dark:text-[#D4AF37] text-[12px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                    <Upload className="w-4 h-4" /> {has ? 'Remplacer' : 'Ajouter'}
                  </button>
                  {has && (
                    <button type="button" disabled={busy === slot.id} onClick={() => remove(slot.id)} className="min-h-[44px] min-w-[44px] rounded-xl border border-red-500/50 text-red-500 flex items-center justify-center cursor-pointer disabled:opacity-50" title="Retirer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-[12px] text-[#57524D] dark:text-gray-400 leading-snug">{slot.hint}</p>
              <input
                ref={(el) => { inputs.current[slot.id] = el; }}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => pick(slot.id, e.target.files?.[0])}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
