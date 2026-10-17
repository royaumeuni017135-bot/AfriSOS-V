import React, { useState, useEffect, useRef } from 'react';
import { db } from '../../config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { FOUNDER_EMAIL } from '../../services/SentinelService';
import { FounderTab } from './founderTypes';
import { Bell, Volume2, VolumeX, X, ArrowRight, Wallet, MessageSquare, Wrench } from 'lucide-react';

interface ToastAlert {
  id: string;
  title: string;
  subtitle?: string;
  type: string;
  category: 'finance' | 'feedback' | 'services';
  tab: FounderTab;
  timestamp: number;
}

interface FounderLiveAlertsProps {
  onNavigateTab: (tab: FounderTab) => void;
}

const SOUND_STORAGE_KEY = 'afrisos_founder_alert_sound_muted';

/**
 * Joue un carillon sonore court et discret via l'API Web Audio (aucun fichier externe requis).
 */
function playShortChime() {
  try {
    const isMuted = localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
    if (isMuted) return;

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    // Note 1 (587.33 Hz - Ré5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);
    gain1.gain.setValueAtTime(0.08, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.15);

    // Note 2 (880.00 Hz - La5)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880.0, now + 0.08);
    gain2.gain.setValueAtTime(0.1, now + 0.08);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.08);
    osc2.stop(now + 0.3);
  } catch (e) {
    // Navigateur peut bloquer l'audio avant interaction utilisateur
    console.debug('[FounderLiveAlerts] Audio context playback note:', e);
  }
}

export const FounderLiveAlerts: React.FC<FounderLiveAlertsProps> = ({ onNavigateTab }) => {
  const { firebaseUser, user } = useAuth();
  const [activeToast, setActiveToast] = useState<ToastAlert | null>(null);
  const [isSoundMuted, setIsSoundMuted] = useState<boolean>(() => {
    return localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
  });

  const isFounderUser = Boolean(
    (firebaseUser?.email && firebaseUser.email.toLowerCase().trim() === FOUNDER_EMAIL.toLowerCase().trim()) ||
    (user?.role as string) === 'SUPER_FOUNDER' ||
    user?.role === 'FOUNDER'
  );

  // Mémorise les IDs existants pour NE PAS alerter au chargement initial
  const knownIdsRef = useRef<Set<string>>(new Set());
  const knownSupportIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDoneRef = useRef<{
    finance: boolean;
    feedback: boolean;
    services: boolean;
    support: boolean;
  }>({
    finance: false,
    feedback: false,
    services: false,
    support: false
  });
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextState = !isSoundMuted;
    setIsSoundMuted(nextState);
    localStorage.setItem(SOUND_STORAGE_KEY, String(nextState));
  };

  const triggerAlert = (alert: ToastAlert) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setActiveToast(alert);
    playShortChime();

    // Fermeture automatique après 5 secondes
    timeoutRef.current = setTimeout(() => {
      setActiveToast(null);
    }, 5000);
  };

  useEffect(() => {
    if (!isFounderUser || !db) return;

    const unsubs: Array<() => void> = [];

    // 1. Écoute temps réel des recharges de portefeuille (creditTopups)
    try {
      const qFinance = query(collection(db, 'creditTopups'), where('status', '==', 'PENDING'));
      unsubs.push(
        onSnapshot(qFinance, (snap) => {
          if (!initialLoadDoneRef.current.finance) {
            snap.docs.forEach(d => knownIdsRef.current.add(d.id));
            initialLoadDoneRef.current.finance = true;
            return;
          }

          snap.docChanges().forEach((change) => {
            if (change.type === 'added' && !knownIdsRef.current.has(change.doc.id)) {
              knownIdsRef.current.add(change.doc.id);
              const data = change.doc.data();
              const amount = data.amount ? `${Number(data.amount).toLocaleString('fr-FR')} XOF` : '';
              triggerAlert({
                id: change.doc.id,
                title: `Recharge Wallet ${amount ? `(${amount})` : ''} en attente`,
                type: 'Recharge Portefeuille',
                category: 'finance',
                tab: 'finance',
                timestamp: Date.now()
              });
            }
          });
        }, (err) => {
          console.warn('[FounderLiveAlerts] Finance listener notice:', err?.message || err);
        })
      );
    } catch (e) {
      console.warn('[FounderLiveAlerts] Finance listener error:', e);
    }

    // 2. Écoute temps réel des retours citoyens (afrisos_feedbacks)
    try {
      const qFeedback = query(
        collection(db, 'afrisos_feedbacks'),
        where('status', 'in', ['NOUVEAU', 'NOUVELLE', 'PENDING'])
      );
      unsubs.push(
        onSnapshot(qFeedback, (snap) => {
          if (!initialLoadDoneRef.current.feedback) {
            snap.docs.forEach(d => knownIdsRef.current.add(d.id));
            initialLoadDoneRef.current.feedback = true;
            return;
          }

          snap.docChanges().forEach((change) => {
            if (change.type === 'added' && !knownIdsRef.current.has(change.doc.id)) {
              knownIdsRef.current.add(change.doc.id);
              const data = change.doc.data();
              const isBug = (data.type || '').toUpperCase() === 'BUG' || change.doc.id.startsWith('bug_');
              triggerAlert({
                id: change.doc.id,
                title: data.title || (isBug ? 'Signalement de bug citoyen' : 'Suggestion citoyenne reçue'),
                type: isBug ? 'Bug Citoyen' : 'Suggestion',
                category: 'feedback',
                tab: 'support',
                timestamp: Date.now()
              });
            }
          });
        }, (err) => {
          console.warn('[FounderLiveAlerts] Feedback listener notice:', err?.message || err);
        })
      );
    } catch (e) {
      console.warn('[FounderLiveAlerts] Feedback listener error:', e);
    }

    // 3. Écoute temps réel des demandes de services (serviceRequests)
    try {
      const qServices = query(collection(db, 'serviceRequests'), where('status', 'in', ['SEARCHING', 'SENT']));
      unsubs.push(
        onSnapshot(qServices, (snap) => {
          if (!initialLoadDoneRef.current.services) {
            snap.docs.forEach(d => knownIdsRef.current.add(d.id));
            initialLoadDoneRef.current.services = true;
            return;
          }

          snap.docChanges().forEach((change) => {
            if (change.type === 'added' && !knownIdsRef.current.has(change.doc.id)) {
              knownIdsRef.current.add(change.doc.id);
              const data = change.doc.data();
              triggerAlert({
                id: change.doc.id,
                title: data.serviceName || data.title || 'Nouvelle demande de dépannage',
                type: 'Demande Dépannage',
                category: 'services',
                tab: 'services',
                timestamp: Date.now()
              });
            }
          });
        }, (err) => {
          console.warn('[FounderLiveAlerts] Services listener notice:', err?.message || err);
        })
      );
    } catch (e) {
      console.warn('[FounderLiveAlerts] Services listener error:', e);
    }

    // 4. Écoute temps réel des messages support citoyens (supportConversations)
    try {
      const qSupport = query(
        collection(db, 'supportConversations'),
        where('status', '==', 'AWAITING_FOUNDER')
      );
      unsubs.push(
        onSnapshot(qSupport, (snap) => {
          if (!initialLoadDoneRef.current.support) {
            snap.docs.forEach(d => knownSupportIdsRef.current.add(d.id));
            initialLoadDoneRef.current.support = true;
            return;
          }

          snap.docChanges().forEach((change) => {
            if (change.type === 'removed') {
              // La conversation n'est plus en attente (répondue ou clôturée par le fondateur)
              knownSupportIdsRef.current.delete(change.doc.id);
              return;
            }

            if ((change.type === 'added' || change.type === 'modified') && !knownSupportIdsRef.current.has(change.doc.id)) {
              knownSupportIdsRef.current.add(change.doc.id);
              const data = change.doc.data();
              const citizenName = (data.userDisplayName || data.userName || data.userEmail || 'Un citoyen').trim();
              triggerAlert({
                id: change.doc.id,
                title: 'Nouveau message support',
                subtitle: `${citizenName} a écrit`,
                type: 'Support',
                category: 'feedback',
                tab: 'support',
                timestamp: Date.now()
              });
            }
          });
        }, (err) => console.warn('[FounderLiveAlerts] Support listener notice:', err.message))
      );
    } catch (e) {
      console.warn('[FounderLiveAlerts] Support listener error:', e);
    }

    return () => {
      unsubs.forEach(u => u());
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [isFounderUser]);

  if (!activeToast) return null;

  const getIcon = () => {
    switch (activeToast.category) {
      case 'finance':
        return <Wallet className="w-5 h-5 text-emerald-400 shrink-0" />;
      case 'feedback':
        return <MessageSquare className="w-5 h-5 text-purple-400 shrink-0" />;
      case 'services':
        return <Wrench className="w-5 h-5 text-blue-400 shrink-0" />;
      default:
        return <Bell className="w-5 h-5 text-[#D4AF37] shrink-0" />;
    }
  };

  return (
    <aside 
      aria-label="Alerte directe Fondateur"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[92vw] max-w-md animate-in slide-in-from-top-4 fade-in duration-200 select-none"
    >
      <div 
        role="button"
        tabIndex={0}
        onClick={() => {
          onNavigateTab(activeToast.tab);
          setActiveToast(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onNavigateTab(activeToast.tab);
            setActiveToast(null);
          }
        }}
        className="w-full bg-[#0F141F] text-white rounded-2xl border-2 border-[#D4AF37] p-3.5 shadow-2xl shadow-[#D4AF37]/20 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#161D2D] transition-all group active:scale-[0.99] relative overflow-hidden"
      >
        {/* Barre d'expiration 5 secondes */}
        <div className="absolute bottom-0 left-0 h-1 bg-[#D4AF37] animate-[width_5s_linear_forwards] w-full origin-left" />

        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-white/5 border border-white/10 shrink-0">
            {getIcon()}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[9px] font-mono font-black uppercase tracking-wider px-1.5 py-0.2 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                {activeToast.type}
              </span>
              <span className="text-[9px] font-mono text-gray-400">
                À l'instant
              </span>
            </div>
            <p className="text-xs font-bold font-sans text-white truncate max-w-[230px] sm:max-w-[280px]">
              {activeToast.title}
            </p>
            {activeToast.subtitle && (
              <p className="text-[11px] font-medium text-gray-300 truncate max-w-[230px] sm:max-w-[280px]">
                {activeToast.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Bouton Muet / Son */}
          <button
            type="button"
            onClick={toggleSound}
            className="p-1.5 rounded-lg hover:bg-white/10 text-gray-300 hover:text-white transition-colors"
            title={isSoundMuted ? "Activer le son des alertes" : "Couper le son des alertes"}
            aria-label={isSoundMuted ? "Activer le son des alertes" : "Couper le son des alertes"}
          >
            {isSoundMuted ? <VolumeX className="w-4 h-4 text-gray-500" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          {/* Flèche d'ouverture */}
          <div className="p-1 rounded-lg bg-[#D4AF37] text-black group-hover:scale-105 transition-transform">
            <ArrowRight className="w-3.5 h-3.5" />
          </div>

          {/* Fermer */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveToast(null);
            }}
            className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10"
            title="Fermer"
            aria-label="Fermer la notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
