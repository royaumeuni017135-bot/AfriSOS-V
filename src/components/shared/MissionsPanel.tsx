import React, { useCallback, useEffect, useState } from 'react';
import { InfoBubble, InfoAnchor } from '../ui/InfoBubble';
import { missionGuide } from '../../shared/missionGuide';
import { Target, HelpCircle, Loader2, Coins } from 'lucide-react';
import { auth } from '../../config/firebase';

interface MissionView {
  id: string;
  kind: 'daily' | 'long' | 'legendary';
  title: string;
  description: string;
  target: number;
  value: number;
  done: boolean;
  claimed: boolean;
  xp: number;
  tokens: number;
  requests?: number;
}

interface MissionsData {
  xp: number;
  level: number;
  rules: { like: number; dislikePenalty: number; minContestors: number; dailyGainCap: number };
  stats: { likesReceived: number; validationsGiven: number };
  missions: { daily: MissionView[]; long: MissionView[]; legendary: MissionView[] };
}

type Tab = 'daily' | 'long' | 'legendary';
const TAB_LABELS: Array<[Tab, string]> = [['daily', 'Du jour'], ['long', 'Longues'], ['legendary', 'Légendaires']];

/** Missions et XP : affichées dans l'onglet Badges. Invisible tant que le Fondateur n'a pas ouvert la fonction. */
export const MissionsPanel: React.FC = () => {
  const [data, setData] = useState<MissionsData | null>(null);
  const [tab, setTab] = useState<Tab>('daily');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const token = await (auth.currentUser as any)?.getIdToken?.();
      if (!token) return;
      const r = await fetch('/api/gamification/me', { headers: { Authorization: `Bearer ${token}` } });
      const j = await r.json().catch(() => ({}));
      if (j?.success && j.enabled) setData(j as MissionsData);
      else setData(null);
    } catch {
      setData(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const claim = async (id: string) => {
    setBusyId(id);
    setMsg(null);
    try {
      const token = await (auth.currentUser as any)?.getIdToken?.();
      const r = await fetch('/api/gamification/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ missionId: id }),
      });
      const j = await r.json().catch(() => ({}));
      if (j?.success) {
        setMsg(`Bravo ! +${j.xp} XP${j.tokens ? `, +${j.tokens} jeton(s)` : ''}${j.requests ? `, +${j.requests} requête(s) pour Raphaël` : ''}.`);
        await load();
      } else {
        setMsg(j?.error || 'Récupération impossible. Réessaie.');
      }
    } catch {
      setMsg('Connexion impossible. Réessaie.');
    }
    setBusyId(null);
  };

  if (!data) return null;
  const list = data.missions[tab] || [];
  const card = 'rounded-2xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] p-3';
  const muted = 'text-[#B8B3A5] light:text-[#756F66]';

  return (
    <div data-testid="missions-panel" className={`${card} space-y-3 text-[#F5F1E6] light:text-[#2D2821]`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-black flex items-center gap-1.5">
          <Target className="w-4 h-4 text-[#D4AF37]" /> Missions
        </h3>
        <span className="text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#8C6D1F]">Niveau {data.level} · {data.xp} XP</span>
      </div>

      <div className="flex gap-1.5">
        {TAB_LABELS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${tab === id ? 'bg-[#D4AF37] text-black' : 'bg-white/5 light:bg-black/5 ' + muted}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'daily' && <p className={`text-[10px] ${muted}`}>Ces missions changent chaque jour et disparaissent à minuit.</p>}
      {tab === 'legendary' && <p className={`text-[10px] ${muted}`}>Les missions rares : les seules qui donnent des jetons, avec beaucoup de requêtes pour Raphaël.</p>}
      {msg && <p className="text-[11px] font-bold text-[#D4AF37] light:text-[#8C6D1F]">{msg}</p>}

      {list.length === 0 ? (
        <p className={`text-[11px] ${muted}`}>Aucune mission pour le moment.</p>
      ) : (
        list.map(m => (
          <div key={m.id} className="rounded-xl border border-white/10 light:border-[#E5E0D5] p-2.5 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <InfoAnchor
                className="min-w-0 flex-1"
                testId={`mission-help-${m.id}`}
                title={`Comment faire : ${m.title}`}
                bubble={(() => {
                  const g = missionGuide(m.id, m.kind);
                  return (
                    <>
                      <ol className="list-decimal pl-4 space-y-1">{g.steps.map((st, i) => <li key={i}>{st}</li>)}</ol>
                      {g.tip && <p className="pt-1 font-semibold text-[var(--text-primary)]">💡 {g.tip}</p>}
                      <p className="pt-1">🎁 Récompense : +{m.xp} XP{m.tokens > 0 ? `, ${m.tokens} jeton(s)` : ''}{(m.requests || 0) > 0 ? `, +${m.requests} requête(s) pour Raphaël` : ''}. Quand la barre est pleine, touche « Récupérer ».</p>
                    </>
                  );
                })()}
              >
                <p className="text-[12px] font-black flex items-center gap-1">{m.title}<HelpCircle className="w-3 h-3 text-[#D4AF37] shrink-0" /></p>
                <p className={`text-[10px] ${muted}`}>{m.description}</p>
                <p className="text-[9px] font-bold text-[#D4AF37] light:text-[#8C6D1F]">Touche pour voir comment faire</p>
              </InfoAnchor>
              <div className="shrink-0 text-right text-[10px] font-extrabold text-[#D4AF37] light:text-[#8C6D1F]">
                +{m.xp} XP
                {m.tokens > 0 && (
                  <span className="flex items-center justify-end gap-0.5"><Coins className="w-3 h-3" />{m.tokens}</span>
                )}
                {(m.requests || 0) > 0 && (
                  <span className="block">+{m.requests} requête{(m.requests || 0) > 1 ? 's' : ''}</span>
                )}
              </div>
            </div>
            <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
              <div className="h-full bg-[#D4AF37]" style={{ width: `${Math.round((m.value / Math.max(1, m.target)) * 100)}%` }} />
            </div>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] ${muted}`}>{m.value} / {m.target}</span>
              {m.claimed ? (
                <span className="text-[10px] font-extrabold text-emerald-400 light:text-emerald-700">✓ Récupérée</span>
              ) : (
                <button type="button" disabled={!m.done || busyId === m.id} onClick={() => claim(m.id)} className="px-3 py-1 rounded-lg bg-[#D4AF37] text-black text-[10px] font-extrabold disabled:opacity-40 cursor-pointer flex items-center gap-1">
                  {busyId === m.id && <Loader2 className="w-3 h-3 animate-spin" />}
                  Récupérer
                </button>
              )}
            </div>
          </div>
        ))
      )}

      <InfoBubble label="Comment ça marche ?" title="Missions & XP" long testId="missions-help">
          <p>• <b>L'XP</b> fait monter ton niveau et débloque les talents de Raphaël.</p>
          <p>• <b>Publier ne rapporte pas d'XP.</b> Ce sont les confirmations de ta publication ou de ton signalement (incendie, accident…) par d'autres comptes vérifiés (e-mail ou téléphone vérifié) qui en donnent : +{data.rules.like} XP par confirmation.</p>
          <p>• <b>Dire la vérité compte :</b> si {data.rules.minContestors} comptes vérifiés différents contestent une publication ou un signalement, tu perds {data.rules.dislikePenalty} XP. Tu ne perds jamais un niveau déjà atteint.</p>
          <p>• <b>Confirmer</b> les signalements des autres compte pour tes missions, <b>à condition d'être sur place</b> (à moins de 500 m du lieu, position du téléphone activée). Depuis chez toi, ta confirmation est enregistrée mais ne rapporte pas d'XP.</p>
          <p>• Les gains par les votes sont limités à {data.rules.dailyGainCap} XP par jour.</p>
          <p>• <b>Missions du jour :</b> elles changent chaque jour et disparaissent à minuit. <b>Missions longues :</b> sans limite de temps. <b>Légendaires :</b> rares, les seules qui donnent des jetons. Beaucoup de missions donnent aussi des <b>requêtes en plus pour Raphaël</b> (en plus de tes 15 gratuites par jour, elles ne s'effacent pas).</p>
          <p>• Appuie sur « Récupérer » quand une mission est terminée. Ton e-mail ou ton téléphone doit être vérifié.</p>
      </InfoBubble>
    </div>
  );
};
