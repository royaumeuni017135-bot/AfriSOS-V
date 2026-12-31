import React, { useState } from 'react';
import { Megaphone, Send } from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { sendTeamMessageFirestore } from '../../services/proBusinessService';
import { useProLanguage } from '../../context/ProLanguageContext';

interface Props {
  businessId: string;
  /** Propriétaire ou administrateur seulement */
  canSend: boolean;
  /** Mode test Fondateur : rien n'est envoyé */
  simulated?: boolean;
  memberCount: number;
}

/** « Message à l'équipe » : visible seulement si le module est actif et si la personne est propriétaire/administrateur. */
export const ProTeamMessage: React.FC<Props> = ({ businessId, canSend, simulated = false, memberCount }) => {
  const { isModuleVisible } = useModuleRegistry();
  const { t } = useProLanguage();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!canSend || !isModuleVisible('pro_team_notifications')) return null;

  const send = async () => {
    const msg = text.trim();
    if (msg.length < 2 || busy) return;
    setBusy(true); setInfo(null); setErr(null);
    try {
      if (simulated) {
        setInfo(t(`🧪 Simulation : message prêt pour ${Math.max(memberCount - 1, 0)} membre(s). Rien n'est envoyé.`, `🧪 Simulation: message ready for ${Math.max(memberCount - 1, 0)} member(s). Nothing is sent.`));
      } else {
        const n = await sendTeamMessageFirestore(businessId, msg);
        setInfo(n > 0 ? t(`Message envoyé à ${n} membre(s).`, `Message sent to ${n} member(s).`) : t("Personne à prévenir pour l'instant (membres absents ou notifications coupées).", 'No one to notify right now (members offline or notifications off).'));
      }
      setText('');
    } catch (e: any) {
      setErr(e?.message || t("Impossible d'envoyer le message.", 'Unable to send the message.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-2">
      <div className="flex items-center gap-2">
        <Megaphone className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
        <p className="text-xs font-black text-[#171513] dark:text-white">{t("Message à l'équipe", 'Message to the team')}</p>
      </div>
      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{t('Seuls les membres de ton équipe le reçoivent. Pas de numéro ni de position.', 'Only your team members receive it. No phone number or location.')}</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 300))}
        rows={2}
        maxLength={300}
        aria-label={t("Message à l'équipe", 'Message to the team')}
        placeholder={t('Ex : Réunion demain à 8h au dépôt.', 'E.g.: Meeting tomorrow at 8am at the depot.')}
        className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
      />
      <button
        type="button"
        onClick={send}
        disabled={busy || text.trim().length < 2}
        className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-xs font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
      >
        <Send className="w-4 h-4" />{busy ? t('Envoi…', 'Sending…') : t("Envoyer à l'équipe", 'Send to the team')}
      </button>
      {info && <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400">{info}</p>}
      {err && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{err}</p>}
    </div>
  );
};
