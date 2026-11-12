import React, { useCallback, useEffect, useState } from 'react';
import { StyleService } from '../../services/communityService';
import { StyleItem } from '../../shared/styleShop';

type VoiceItem = StyleItem & { edition?: { remaining: number | null } | null };

/** Réglages gratuits : les autres voix s'obtiennent dans la Boutique de style. */
export const FREE_VOICE_PRESETS = [
  { label: '🙂 Naturelle', speed: 1.0, pitch: 1.0 },
  { label: '🧘 Posée', speed: 0.85, pitch: 0.9 }
];

interface Props {
  /** Boutique de style active pour les citoyens ? Sinon tous les anciens réglages restent gratuits. */
  shopVisible: boolean;
  equippedVoiceId: string | null;
  playbackSpeed: number;
  voicePitch: number;
  onPreset: (speed: number, pitch: number) => void;
  onTest: () => void;
}

const LEGACY_FREE = [
  { label: '⚡ Dynamique', speed: 1.3, pitch: 1.1 },
  { label: '🎙️ Grave', speed: 0.95, pitch: 0.6 },
  { label: '🌸 Douce', speed: 0.9, pitch: 1.35 },
  { label: '🚨 Alerte', speed: 1.5, pitch: 1.0 }
];

export const RaphaelVoiceShelf: React.FC<Props> = ({ shopVisible, equippedVoiceId, playbackSpeed, voicePitch, onPreset, onTest }) => {
  const [voices, setVoices] = useState<VoiceItem[]>([]);
  const [owned, setOwned] = useState<string[]>([]);
  const [balance, setBalance] = useState(0);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!shopVisible) return;
    StyleService.catalog()
      .then((r) => { setVoices(r.items.filter((i) => i.kind === 'voice')); setOwned(r.owned); setBalance(r.balance); })
      .catch(() => {});
  }, [shopVisible]);
  useEffect(() => { load(); }, [load]);

  const act = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id); setMsg('');
    try { await fn(); setMsg(ok); load(); } catch (e: any) { setMsg(e.message); load(); } finally { setBusy(null); }
  };

  const presets = shopVisible ? FREE_VOICE_PRESETS : [...FREE_VOICE_PRESETS, ...LEGACY_FREE];
  const equipped = voices.find((v) => v.id === equippedVoiceId) || null;
  const btn = 'py-2 rounded-xl border text-[10px] font-bold cursor-pointer transition-all active:scale-95';

  return (
    <div className="space-y-2" data-testid="raphael-voice-shelf">
      <label className="text-[11px] font-semibold text-gray-300 light:text-gray-700 block">Style de voix :</label>

      {equippedVoiceId && (
        <div className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 p-2.5 space-y-1.5">
          <p className="text-[11px] font-bold text-[#D4AF37]">🎙️ Voix équipée : {equipped?.name || 'voix de la boutique'}</p>
          <p className="text-[10px] text-gray-300 light:text-gray-700">Elle remplace la vitesse et la tonalité ci-dessous, partout où Raphaël parle.</p>
          <div className="flex gap-2">
            <button type="button" onClick={onTest} className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-black text-[10px] font-black cursor-pointer">Écouter</button>
            <button type="button" disabled={busy === 'none'} onClick={() => act('none', () => StyleService.equip('voice', null), 'Voix remise par défaut.')} className="px-2.5 py-1 rounded-lg border border-red-500/50 text-red-400 text-[10px] font-bold cursor-pointer">Retirer</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        {presets.map((p) => {
          const active = !equippedVoiceId && Math.abs(playbackSpeed - p.speed) < 0.03 && Math.abs(voicePitch - p.pitch) < 0.03;
          return (
            <button key={p.label} type="button" disabled={!!equippedVoiceId} onClick={() => onPreset(p.speed, p.pitch)}
              className={`${btn} ${active ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-black/30 light:bg-gray-100 text-gray-300 light:text-gray-700 border-gray-700 light:border-gray-300'} ${equippedVoiceId ? 'opacity-40' : ''}`}>
              {p.label}
            </button>
          );
        })}
      </div>

      {shopVisible && voices.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-semibold text-gray-300 light:text-gray-700">Voix de la boutique <span className="font-normal text-gray-400">(solde : {balance} jetons)</span></p>
          {voices.map((v) => {
            const has = owned.includes(v.id);
            const isOn = v.id === equippedVoiceId;
            return (
              <div key={v.id} className="flex items-center justify-between gap-2 rounded-xl border border-gray-700 light:border-gray-300 px-2.5 py-1.5">
                <span className="text-[11px] text-gray-200 light:text-[#171513] truncate">{has ? '' : '🔒 '}{v.name}</span>
                {isOn ? <span className="text-[10px] font-black text-[#D4AF37]">Équipée ✓</span>
                  : has ? <button type="button" disabled={busy === v.id} onClick={() => act(v.id, () => StyleService.equip('voice', v.id), 'Voix équipée.')} className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-black text-[10px] font-black cursor-pointer">Équiper</button>
                  : <button type="button" disabled={busy === v.id || balance < v.price} onClick={() => act(v.id, () => StyleService.purchase(v.id, v.price), 'Voix achetée.')} className="px-2.5 py-1 rounded-lg border border-[#D4AF37]/60 text-[#D4AF37] text-[10px] font-black cursor-pointer disabled:opacity-40">Acheter {v.price}</button>}
              </div>
            );
          })}
          {msg && <p className="text-[10px] text-[#D4AF37]">{msg}</p>}
        </div>
      )}
    </div>
  );
};

export default RaphaelVoiceShelf;
