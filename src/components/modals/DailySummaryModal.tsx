import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, ShieldAlert, MapPin, AlertTriangle, TrendingUp, Lightbulb, Radio } from 'lucide-react';
import { MissionsPanel } from '../shared/MissionsPanel';
import { PopupHeader } from '../Navigation/PopupHeader';
import { CityPreset, Incident, Alert } from '../../types';
import { filterIncidentsForCity, filterAlertsForCity } from '../../data/locations';
import { calculateGeneralRisk, formatTimeAgo } from '../../utils/storage';
import { isIncidentExpired } from '../../services/IncidentExpirationService';
import { CopilotService } from '../../services/CopilotService';
import { AlertRepository } from '../../repositories/AlertRepository';
import { auth } from '../../config/firebase';
import { TrendsService } from '../../services/TrendsService';

interface DailySummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCity: CityPreset;
  incidents: Incident[];
  onOpenCopilot?: (query?: string) => void;
}

const SEVERITY_RANK: Record<string, number> = { critique: 4, eleve: 3, modere: 2, faible: 1 };
const SAFETY_TIPS = [
  'Partage ta position en direct avec un proche avant un trajet de nuit.',
  'Avant de monter dans un taxi, envoie la plaque à quelqu\'un de confiance.',
  'Ne montre pas ton téléphone dans la rue : sors-le seulement quand tu en as besoin.',
  'Mémorise 2 numéros d\'urgence par cœur, ton téléphone peut être déchargé.',
  'Si on te demande un code reçu par SMS, c\'est une arnaque : ne le donne jamais.',
  'Repère les sorties dès que tu entres dans un lieu bondé.',
  'Évite les raccourcis isolés la nuit, même s\'ils sont plus rapides.',
  'Garde ton portefeuille et ton téléphone dans des poches différentes.',
  'Un message qui te met la pression pour payer vite est presque toujours une arnaque.',
  'Prévins un proche de ton heure d\'arrivée et préviens-le une fois arrivé.',
  'Confirme un signalement seulement si tu as vu la situation toi-même.',
  'Charge ton téléphone avant de sortir, c\'est ton premier outil de sécurité.',
  'En cas de doute sur une personne, change de trottoir et rejoins un endroit éclairé.',
  'Ne laisse jamais ton verre sans surveillance dans un lieu public.',
];

const SEVERITY_LABEL: Record<string, string> = { critique: 'Critique', eleve: 'Élevée', modere: 'Modérée', faible: 'Faible' };

/** Page « Sommaire du jour » : point de situation de la zone choisie, calculé sur le téléphone. */
export const DailySummaryModal: React.FC<DailySummaryModalProps> = ({ isOpen, onClose, selectedCity, incidents, onOpenCopilot }) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [founderMessage, setFounderMessage] = useState('');
  const [trendWindow, setTrendWindow] = useState(24);
  const [trendsOn, setTrendsOn] = useState(true);
  // Rafraîchit le calcul chaque minute (un signalement qui expire disparaît sans rouvrir la page).
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!isOpen) return;
    const t = setInterval(() => setTick(n => n + 1), 60000);
    return () => clearInterval(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    // Mission « Lire le sommaire du jour » : simple signal au serveur (sans effet si les missions sont fermées).
    (async () => {
      try {
        const token = await (auth.currentUser as any)?.getIdToken?.();
        if (!token) return;
        await fetch('/api/gamification/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ type: 'summary_open' }),
        });
      } catch { /* sans gravité */ }
    })();
    let mounted = true;
    try {
      setAlerts(AlertRepository.getAll());
    } catch { /* sans gravité */ }
    let unsubAlerts: (() => void) | undefined;
    let unsubTrends: (() => void) | undefined;
    try {
      unsubAlerts = AlertRepository.subscribeToAlerts((list) => { if (mounted) setAlerts(list); });
    } catch { /* sans gravité */ }
    try {
      unsubTrends = TrendsService.subscribeConfig((cfg) => {
        if (!mounted) return;
        setFounderMessage(String(cfg?.dailySummaryMessage || '').trim());
        if (cfg?.autoWindowHours > 0) setTrendWindow(cfg.autoWindowHours);
        setTrendsOn(cfg?.enabled !== false);
      });
    } catch { /* sans gravité */ }
    return () => {
      mounted = false;
      try { unsubAlerts?.(); } catch { /* sans gravité */ }
      try { unsubTrends?.(); } catch { /* sans gravité */ }
    };
  }, [isOpen]);

  const cityIncidents = useMemo(() => {
    try {
      return filterIncidentsForCity(incidents || [], selectedCity).filter(i => !isIncidentExpired(i));
    } catch {
      return [];
    }
  }, [incidents, selectedCity, tick]);

  const cityAlerts = useMemo(() => {
    try {
      return filterAlertsForCity(alerts || [], selectedCity);
    } catch {
      return [];
    }
  }, [alerts, selectedCity]);

  const risk = useMemo(() => calculateGeneralRisk(cityIncidents), [cityIncidents]);
  const summaryText = useMemo(() => CopilotService.getDailySummaryLocal(selectedCity, cityIncidents, cityAlerts), [selectedCity, cityIncidents, cityAlerts]);
  const topIncidents = useMemo(
    () =>
      [...cityIncidents]
        .sort((a, b) => (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0) || String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 5),
    [cityIncidents]
  );

  const recentIncidents = useMemo(
    () => [...cityIncidents].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 4),
    [cityIncidents]
  );
  const trending = useMemo(() => {
    try {
      return cityIncidents
        .map(i => ({ i, score: TrendsService.calculateTrendScore(i.confirmationsCount || 0, String(i.createdAt), trendWindow) }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map(x => x.i);
    } catch {
      return [];
    }
  }, [cityIncidents, trendWindow, tick]);
  const tipOfDay = SAFETY_TIPS[Math.floor(Date.now() / 86400000) % SAFETY_TIPS.length];

  if (!isOpen) return null;

  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const card = 'rounded-2xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] p-3.5';

  return (
    <div data-testid="daily-summary-modal" data-desktop-overlay="true" className="fixed inset-0 z-[260] flex items-end sm:items-center justify-center bg-black/80 light:bg-black/45 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] border border-[#D4AF37]/30 light:border-[#D4AF37]/40 rounded-t-3xl sm:rounded-3xl shadow-2xl h-[82dvh] sm:h-[80vh] flex flex-col overflow-hidden font-sans animate-bottom-sheet text-[#F5F1E6] light:text-[#2D2821]"
        onClick={(e) => e.stopPropagation()}
      >
        <PopupHeader icon={Sparkles} title="Sommaire du jour" subtitle={<span className="capitalize">{selectedCity.name} • {today}</span>} onClose={onClose} />
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-10 space-y-3" style={{ WebkitOverflowScrolling: 'touch' }}>
        {founderMessage && (
          <div className="rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 p-3.5 text-[12px] font-bold text-[#D4AF37] light:text-[#8C6D1F] whitespace-pre-line">
            📢 {founderMessage}
          </div>
        )}

        <div className={card}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black flex items-center gap-1.5"><ShieldAlert className="w-4 h-4 text-[#D4AF37]" /> Niveau de risque</span>
            <span className="text-xs font-black text-[#D4AF37] light:text-[#8C6D1F]">{risk.label}</span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-black/20 overflow-hidden">
            <div className="h-full bg-[#D4AF37]" style={{ width: `${Math.max(4, Math.min(100, risk.score))}%` }} />
          </div>
          <p className="mt-2 text-[11px] text-[#B8B3A5] light:text-[#756F66]">🛡️ Conseil : {risk.advice}</p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className={card}><p className="text-lg font-black">{cityAlerts.length}</p><p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Alertes officielles</p></div>
          <div className={card}><p className="text-lg font-black">{cityIncidents.length}</p><p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Signalements actifs</p></div>
          <div className={card}><p className="text-lg font-black">{risk.criticalCount}</p><p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Graves</p></div>
        </div>

        <div className={`${card} space-y-2`}>
          <p className="text-xs font-black flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 text-[#D4AF37]" /> À savoir aujourd'hui</p>
          {topIncidents.length === 0 ? (
            <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Rien de notable : la zone est calme pour le moment.</p>
          ) : (
            topIncidents.map(i => (
              <div key={i.id} className="flex items-start justify-between gap-2 text-[11px] border-t border-white/5 light:border-black/5 pt-1.5 first:border-0 first:pt-0">
                <span className="font-bold min-w-0 break-words">{i.title}</span>
                <span className="shrink-0 text-right text-[10px] text-[#B8B3A5] light:text-[#756F66]">
                  {SEVERITY_LABEL[i.severity] || i.severity} · {i.confirmationsCount || 0} conf.
                  <br />
                  {formatTimeAgo(i.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>

        <div className={`${card} space-y-2`}>
          <p className="text-xs font-black flex items-center gap-1.5"><Radio className="w-4 h-4 text-[#D4AF37]" /> Près de toi, récemment</p>
          {recentIncidents.length === 0 ? (
            <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Aucun signalement récent dans ta zone.</p>
          ) : (
            recentIncidents.map(i => (
              <div key={i.id} className="flex items-start justify-between gap-2 text-[11px] border-t border-white/5 light:border-black/5 pt-1.5 first:border-0 first:pt-0">
                <span className="font-bold min-w-0 break-words">{i.title}</span>
                <span className="shrink-0 text-[10px] text-[#B8B3A5] light:text-[#756F66]">{formatTimeAgo(i.createdAt)}</span>
              </div>
            ))
          )}
        </div>

        {trendsOn && (
          <div className={`${card} space-y-2`}>
            <p className="text-xs font-black flex items-center gap-1.5"><TrendingUp className="w-4 h-4 text-[#D4AF37]" /> Tendances</p>
            {trending.length === 0 ? (
              <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Rien ne monte pour l'instant : aucun signalement très confirmé.</p>
            ) : (
              trending.map((i, idx) => (
                <div key={i.id} className="flex items-start justify-between gap-2 text-[11px]">
                  <span className="font-bold min-w-0 break-words">{idx + 1}. {i.title}</span>
                  <span className="shrink-0 text-[10px] text-[#B8B3A5] light:text-[#756F66]">{i.confirmationsCount || 0} conf.</span>
                </div>
              ))
            )}
          </div>
        )}

        <MissionsPanel />

        <div className="rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 p-3.5">
          <p className="text-xs font-black flex items-center gap-1.5 text-[#D4AF37] light:text-[#8C6D1F]"><Lightbulb className="w-4 h-4" /> Conseil sécurité du jour</p>
          <p className="mt-1 text-[11px] leading-relaxed">{tipOfDay}</p>
        </div>

        {onOpenCopilot && (
          <button
            type="button"
            onClick={() => { onClose(); onOpenCopilot(summaryText); }}
            className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black text-xs font-extrabold cursor-pointer"
          >
            🤖 Parler à Raphaël de ce sommaire
          </button>
        )}
        <p className="text-[10px] text-center text-[#B8B3A5] light:text-[#756F66]">Calculé sur ton téléphone à partir des signalements et alertes de ta zone.</p>
        </div>
      </div>
    </div>
  );
};
