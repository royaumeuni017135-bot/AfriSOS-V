import React, { useEffect, useState } from 'react';
import { Music2, Play, ChevronDown } from 'lucide-react';
import {
  SELECTABLE_SOUND_IDS,
  SOUND_SLOTS,
  SoundsMap,
  getSoundChoice,
  setSoundChoice,
  subscribeNotificationSounds,
  previewSound
} from '../../services/notificationSoundService';

/**
 * Choix du son des notifications (application ouverte) + guide pour le son du téléphone verrouillé.
 * Affiché seulement si le module « Sons de notification » est actif pour l'utilisateur (Fondateur : toujours).
 */
export const NotificationSoundPicker: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [sounds, setSounds] = useState<SoundsMap>({});
  const [choice, setChoice] = useState<string>(() => getSoundChoice());

  useEffect(() => subscribeNotificationSounds(setSounds), []);

  const available = SOUND_SLOTS.filter(s => SELECTABLE_SOUND_IDS.includes(s.id) && sounds[s.id]);

  const select = (id: string) => { setChoice(id); setSoundChoice(id); };

  return (
    <div data-testid="notification-sound-picker" className="rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        className="w-full min-h-[44px] p-3 flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="flex items-center gap-2 text-xs font-bold text-gray-200 light:text-[#171513]">
          <Music2 className="w-4 h-4 text-[#D4AF37]" /> Son des notifications
        </span>
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-3">
          <div className="space-y-1.5">
            <p className="text-[12px] font-bold text-gray-200 light:text-[#171513]">Application ouverte</p>
            <label className="flex items-center gap-2 min-h-[44px] cursor-pointer text-[13px] text-gray-200 light:text-[#171513]">
              <input type="radio" name="notif-sound" checked={choice === 'default' || !sounds[choice]} onChange={() => select('default')} />
              Son par défaut de l'application
            </label>
            {available.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 min-h-[44px]">
                <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer text-[13px] text-gray-200 light:text-[#171513]">
                  <input type="radio" name="notif-sound" checked={choice === s.id} onChange={() => select(s.id)} />
                  <span className="truncate">{s.label}</span>
                </label>
                <button type="button" onClick={() => previewSound(sounds[s.id])} className="min-h-[44px] min-w-[44px] rounded-xl bg-[#D4AF37] text-black flex items-center justify-center cursor-pointer" title="Écouter">
                  <Play className="w-4 h-4" />
                </button>
              </div>
            ))}
            {available.length === 0 && (
              <p className="text-[12px] text-gray-400 light:text-[#57524D] leading-snug">
                Aucun son ajouté pour l'instant. Ajoute-les dans le tableau fondateur, Système & Audit, « Sons de notification ».
              </p>
            )}
            <p className="text-[12px] text-gray-400 light:text-[#57524D] leading-snug">
              Les alertes graves (SOS) gardent leur propre son.
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[12px] font-bold text-gray-200 light:text-[#171513]">Téléphone verrouillé ou application fermée</p>
            <p className="text-[12px] text-gray-400 light:text-[#57524D] leading-snug">
              C'est le téléphone qui joue le son. Pour le changer : réglages Android, Notifications, AfriSOS, puis choisis le son de la catégorie. Les alertes SOS vibrent plus fort et plus longtemps que les autres notifications.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
