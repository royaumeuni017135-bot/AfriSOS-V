import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { ModuleStatus } from '../../types/moduleRegistry';
import { FounderTab } from './founderTypes';

/**
 * Raccourcis « engrenage » : relient chaque page du module Fondateur aux modules citoyens correspondants.
 * Les statuts sont les MÊMES que dans le centre de déploiement (même registre, même enregistrement).
 * Le SOS n'apparaît volontairement jamais ici (on ne coupe pas un SOS par un raccourci).
 */
export const FOUNDER_TAB_MODULES: Partial<Record<FounderTab, { ids: string[]; note: string }>> = {
  'about-page': {
    ids: ['about'],
    note: "Page « Qui est derrière AfriSOS ? », ouverte depuis le menu latéral (dernier bouton). En Maintenance ou Bientôt, le citoyen voit un écran d'attente ; en Masqué ou Désactivé, le bouton disparaît du menu latéral."
  },
  'community-trust': {
    ids: ['referral_share', 'community_trust', 'referral', 'arrival_confirm', 'neighborhood_groups', 'transparency_report', 'campaigns', 'style_shop', 'wheel_fortune'],
    note: "Communauté de confiance : le module parent puis chaque service, avec les Campagnes de récompense, la Boutique de style et la Roue à jetons. Tout est masqué par défaut."
  },
  overview: {
    ids: ['founder_live_connections'],
    note: "Connexions en direct (bouton 👥) : tant que le module n'est pas Actif, aucune activité n'est enregistrée."
  },
  'missing-persons': {
    ids: ['missing_persons'],
    note: "Module Personnes disparues. Tant qu'il est Masqué, aucun citoyen ne le voit et le serveur refuse ses routes."
  },
  family: {
    ids: ['family'],
    note: "Cercle familial (abonnements). Masqué par défaut : actif seulement quand tu le décides."
  },
  'faq-questions': { ids: ['support_faq'], note: "Questions fréquentes de l'aide et support." },
  business: {
    ids: ['pro_dashboard', 'pro_verification', 'pro_fleet_monitoring', 'pro_zone_alerts'],
    note: "Espace Pro / Flotte et ses sous-modules (vérification, suivi de flotte, alertes de zone)."
  },
  finance: {
    ids: ['wallet', 'monetization', 'security_pack', 'offers_rayon_me', 'offers_rayon_family', 'offers_rayon_biz', 'offer_gift_pack', 'offer_sentinel_pass', 'offer_pass_trajet', 'offer_pack_etudiant', 'offer_family', 'offer_pack_famille_securite', 'offer_pack_aines', 'offer_chauffeur', 'offer_pro', 'offer_ultra', 'offer_pack_communaute'],
    note: "Boutique (la vitrine se modifie depuis la Boutique elle-même), offres, abonnements et Pack Sécurité."
  },
  sentinels: { ids: ['sentinel'], note: "Espace Sentinelle." },
  intelligence: { ids: ['intelligence'], note: "Centre de renseignement citoyen." },
  mobility: { ids: ['trip_protection'], note: "Protection de trajet." },
  map: { ids: ['map'], note: "Carte citoyenne." },
  alerts: { ids: ['alerts'], note: "Alertes citoyennes." },
  support: { ids: ['support', 'support_chat'], note: "Support et discussion avec l'équipe." },
  services: { ids: ['services'], note: "Services et secours." },
  moderation: { ids: ['report'], note: "Formulaire de signalement citoyen." },
  engine: { ids: ['copilot'], note: "Copilote Raphaël côté citoyen." },
  users: { ids: ['avatar_shop', 'cosmetic_token_satchel'], note: "Boutique d'avatars et sacoche de jetons." }
};

const STATUS_CHOICES: { value: ModuleStatus; label: string; hint: string; cls: string }[] = [
  { value: 'ACTIVE', label: 'Actif', hint: 'Visible et utilisable par tous', cls: 'border-emerald-500/50 text-emerald-300 bg-emerald-500/10' },
  { value: 'MAINTENANCE', label: 'Maintenance', hint: "Écran « en maintenance » pour les citoyens", cls: 'border-amber-500/50 text-amber-300 bg-amber-500/10' },
  { value: 'COMING_SOON', label: 'Bientôt', hint: 'Écran « bientôt disponible »', cls: 'border-[#D4AF37]/50 text-[#D4AF37] bg-[#D4AF37]/10' },
  { value: 'HIDDEN', label: 'Masqué', hint: 'Invisible pour les citoyens', cls: 'border-gray-500/50 text-gray-300 bg-gray-500/10' },
  { value: 'INACTIVE', label: 'Désactivé', hint: 'Coupé pour tous sauf toi', cls: 'border-red-500/50 text-red-300 bg-red-500/10' }
];

interface Props {
  tab?: FounderTab;
  /** Pour une page citoyenne : liste des modules à piloter (remplace le raccourci par onglet Fondateur). */
  ids?: string[];
  note?: string;
  positionClass?: string;
}

export const FounderModuleGear: React.FC<Props> = ({ tab, ids, note, positionClass }) => {
  const cfg = ids ? { ids, note: note || '' } : (tab ? FOUNDER_TAB_MODULES[tab] : undefined);
  const { getModule, getModuleStatus, updateModule, validateStatusChange, isSuperFounder } = useModuleRegistry();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<{ id: string; status: ModuleStatus } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Bouton déplaçable (il cachait parfois l'écran) : la position est retenue sur cet appareil.
  const GEAR_KEY = 'afrisos_founder_gear_pos';
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(GEAR_KEY) || 'null');
      if (v && typeof v.x === 'number' && typeof v.y === 'number') return v;
    } catch { /* stockage indisponible : position par défaut */ }
    return null;
  });
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const clamp = (x: number, y: number) => ({
    x: Math.min(Math.max(4, x), Math.max(4, window.innerWidth - 52)),
    y: Math.min(Math.max(4, y), Math.max(4, window.innerHeight - 52))
  });

  if (!cfg || !isSuperFounder) return null;

  const apply = async (id: string, status: ModuleStatus) => {
    setPending(null);
    setMessage(null);
    const check = validateStatusChange ? validateStatusChange(id, status) : { allowed: true };
    if (!check.allowed) {
      setMessage({ ok: false, text: check.reason || 'Changement refusé.' });
      return;
    }
    setBusy(id);
    try {
      // Même règle que le centre de déploiement : la visibilité citoyenne suit le statut.
      const isCitizenVisible = status === 'ACTIVE' || status === 'COMING_SOON' || status === 'MAINTENANCE';
      const res = await updateModule(id, { status, isCitizenVisible });
      setMessage(
        (res as any)?.success !== false
          ? { ok: true, text: 'Statut enregistré (synchronisé avec le centre de déploiement).' }
          : { ok: false, text: (res as any)?.error || "Impossible d'enregistrer le statut." }
      );
    } catch {
      setMessage({ ok: false, text: "Impossible d'enregistrer le statut." });
    } finally {
      setBusy(null);
    }
  };

  const choose = (id: string, status: ModuleStatus) => {
    if (getModuleStatus(id) === status) return;
    // Une seconde pression confirme tout ce qui coupe ou masque un module.
    if (status !== 'ACTIVE' && !(pending && pending.id === id && pending.status === status)) {
      setPending({ id, status });
      setMessage(null);
      return;
    }
    void apply(id, status);
  };

  return (
    <>
      <button
        type="button"
        data-testid="founder-module-gear"
        onPointerDown={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY, moved: false };
          try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignoré */ }
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (!d.moved && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) < 8) return;
          d.moved = true;
          setPos(clamp(e.clientX - d.dx, e.clientY - d.dy));
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d?.moved) {
            try { if (pos) localStorage.setItem(GEAR_KEY, JSON.stringify(pos)); } catch { /* ignoré */ }
            return;
          }
          setOpen(true); setMessage(null); setPending(null);
        }}
        onPointerCancel={() => { drag.current = null; }}
        style={pos ? { left: pos.x, top: pos.y, touchAction: 'none' } : { touchAction: 'none' }}
        className={`fixed ${pos ? '' : `left-4 ${positionClass || 'bottom-24 desktop:bottom-8'}`} z-40 w-12 h-12 rounded-full bg-[#D4AF37] text-black shadow-xl shadow-black/40 flex items-center justify-center active:scale-95 transition-transform cursor-grab`}
        aria-label="Réglages rapides de cette page (déplaçable)"
        title="Réglages rapides — glisse pour déplacer"
      >
        <Settings className="w-6 h-6" />
      </button>

      {open && createPortal(
        <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-lg p-0 sm:p-4" onClick={() => setOpen(false)}>
          <div
            className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0A0A0A] border border-[#D4AF37]/40 text-white p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-[#D4AF37] flex items-center gap-2">
                  <Settings className="w-4 h-4" /> Réglages rapides
                </h2>
                <p className="text-[11px] text-gray-400 mt-1 leading-relaxed">{cfg.note}</p>
              </div>
              <button onClick={() => setOpen(false)} className="p-2 rounded-xl bg-white/5 border border-white/10" aria-label="Fermer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {cfg.ids.map((id) => {
              const mod = getModule(id);
              const current = getModuleStatus(id);
              return (
                <div key={id} className="rounded-2xl border border-white/10 bg-white/5 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">{mod?.name || id}</span>
                    <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded border border-white/20 text-gray-300 uppercase">
                      {STATUS_CHOICES.find((c) => c.value === current)?.label || current}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {STATUS_CHOICES.map((c) => {
                      const isCurrent = current === c.value;
                      const isPending = pending?.id === id && pending.status === c.value;
                      return (
                        <button
                          key={c.value}
                          type="button"
                          disabled={busy === id}
                          onClick={() => choose(id, c.value)}
                          className={`px-2 py-2 rounded-xl border text-xs font-bold text-left transition-all ${
                            isCurrent ? `${c.cls} ring-2 ring-white/30` : 'border-white/10 text-gray-300 hover:border-white/30'
                          } ${isPending ? 'ring-2 ring-red-400 bg-red-500/10' : ''}`}
                        >
                          <span className="block">{isPending ? 'Confirmer ?' : c.label}</span>
                          <span className="block text-[9px] font-normal text-gray-400 leading-tight">
                            {isPending ? 'Touche encore pour valider' : c.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {message && (
              <div className={`flex items-start gap-2 text-xs rounded-xl p-2.5 border ${message.ok ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10' : 'border-red-500/40 text-red-300 bg-red-500/10'}`}>
                {message.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <span>{message.text}</span>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
