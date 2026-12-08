import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Bell, Map as MapIcon, X, Check } from 'lucide-react';
import { auth } from '../config/firebase';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { PushNotificationService } from '../services/PushNotificationService';

/**
 * Carte d'accueil après l'inscription (3 étapes, toutes facultatives) : quartier, notifications, carte.
 * - Module « welcome_setup » : caché par défaut, le Fondateur l'active quand il le décide.
 * - Jamais avant l'écran d'âge : la carte attend que l'âge soit confirmé (vérifié côté serveur).
 * - Une seule fois par compte (sur tous les appareils), et seulement pour un compte récent.
 * - Aucune demande de faire un signalement.
 * - Aperçu pour le Fondateur : ajouter ?welcome=preview à l'adresse du site (rien n'est enregistré).
 */
interface Props {
  isGuest: boolean;
  firebaseUser: any;
  isFounder: boolean;
  userId?: string;
  cityName: string;
  onOpenZoneSelector: () => void;
  onOpenMap: () => void;
}

const doneKey = (uid: string) => `afrisos_welcome_done_${uid}`;

export const WelcomeSetupCard: React.FC<Props> = ({ isGuest, firebaseUser, isFounder, userId, cityName, onOpenZoneSelector, onOpenMap }) => {
  const { isModuleVisible } = useModuleRegistry();
  const uid: string | undefined = firebaseUser?.uid;
  const preview = isFounder && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('welcome') === 'preview';
  const moduleOn = preview || isModuleVisible('welcome_setup');
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [pushMsg, setPushMsg] = useState('');
  const [pushOk, setPushOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const decided = useRef(false);
  // Ordre voulu : âge → politique (J'accepte) → tutoriel. On attend donc la fin du consentement.
  const [wanted, setWanted] = useState(false);
  const [consentOk, setConsentOk] = useState<boolean>(() => { try { return (window as any).__afrisosConsent === 'ok'; } catch { return false; } });
  useEffect(() => {
    const on = () => { try { setConsentOk((window as any).__afrisosConsent === 'ok'); } catch { /* ignore */ } };
    window.addEventListener('afrisos_consent_changed', on);
    return () => window.removeEventListener('afrisos_consent_changed', on);
  }, []);
  useEffect(() => { if (wanted && consentOk) setShow(true); }, [wanted, consentOk]);

  useEffect(() => {
    if (preview) { setShow(true); return; }
    if (!moduleOn || isGuest || !uid || isFounder) { setShow(false); return; }
    try { if (localStorage.getItem(doneKey(uid)) === '1') return; } catch { /* ignore */ }
    let alive = true;
    decided.current = false;
    const check = async () => {
      if (decided.current) return;
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/age/status', { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok || !alive) return;
        const d = await res.json();
        if (d.refused) { decided.current = true; return; }
        if (!d.confirmed) return; // l'écran d'âge passe d'abord : on revérifie plus tard
        decided.current = true;
        if (d.welcomePending && alive) setWanted(true);
      } catch { /* on réessaiera */ }
    };
    check();
    const t = window.setInterval(() => { if (decided.current) window.clearInterval(t); else check(); }, 6000);
    const stop = window.setTimeout(() => window.clearInterval(t), 10 * 60 * 1000);
    return () => { alive = false; window.clearInterval(t); window.clearTimeout(stop); };
  }, [moduleOn, isGuest, uid, isFounder, preview]);

  if (!show) return null;

  const finish = async () => {
    setShow(false);
    if (preview || !uid) return;
    try { localStorage.setItem(doneKey(uid), '1'); } catch { /* ignore */ }
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (token) await fetch('/api/profile/welcome-done', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    } catch { /* silencieux */ }
  };

  const enablePush = async () => {
    if (busy) return;
    setPushMsg('');
    if (typeof Notification === 'undefined' || !PushNotificationService.isPushSupported()) {
      setPushMsg("Ton téléphone ou ton navigateur ne permet pas les notifications ici. Installe AfriSOS sur ton écran d'accueil, puis réessaie dans Paramètres.");
      return;
    }
    if (Notification.permission === 'denied') {
      setPushMsg("Les notifications sont bloquées pour AfriSOS. Ouvre les réglages du navigateur (le cadenas à côté de l'adresse), autorise les notifications, puis reviens.");
      return;
    }
    setBusy(true);
    setPushMsg('Une fenêtre va s\'ouvrir : appuie sur « Autoriser ».');
    try {
      // La demande est faite tout de suite, pendant le clic (sinon le navigateur peut l'ignorer).
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setPushMsg(perm === 'denied'
          ? "Tu as refusé. Tu pourras changer d'avis dans les réglages du navigateur ou dans Paramètres."
          : "Pas de réponse à la demande. Tu pourras réessayer dans Paramètres.");
        setBusy(false);
        return;
      }
      setPushMsg('Activation en cours…');
      const idToken = firebaseUser ? await firebaseUser.getIdToken() : undefined;
      const res = await Promise.race([
        PushNotificationService.subscribeToPush(userId || uid || '', idToken),
        new Promise<{ success: false; error: string }>((resolve) => window.setTimeout(() => resolve({ success: false, error: '[Délai] Réponse trop lente' }), 20000))
      ]);
      if (res.success) {
        setPushOk(true);
        setPushMsg("C'est activé. Tu recevras les alertes importantes.");
      } else {
        const detail = String(res.error || '').slice(0, 140);
        setPushMsg(`Autorisation accordée, mais l'activation n'a pas abouti. Tu pourras réessayer dans Paramètres.${detail ? ` (${detail})` : ''}`);
      }
    } catch (e: any) {
      setPushMsg(`Impossible pour le moment. Tu pourras réessayer dans Paramètres. (${String(e?.message || '').slice(0, 100)})`);
    }
    setBusy(false);
  };

  const steps = [
    {
      icon: <MapPin className="w-7 h-7 text-[#8A6A12] dark:text-[#D4AF37]" />,
      title: 'Choisis ton quartier',
      text: 'Pour voir ce qui se passe près de chez toi. Tu peux le changer quand tu veux.',
      body: (
        <div className="space-y-2">
          <p className="text-sm font-bold text-gray-900 dark:text-white">Zone actuelle : {cityName}</p>
          <button type="button" onClick={onOpenZoneSelector} className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black text-sm font-black">Choisir ma zone</button>
        </div>
      )
    },
    {
      icon: <Bell className="w-7 h-7 text-[#8A6A12] dark:text-[#D4AF37]" />,
      title: 'Reçois les alertes importantes',
      text: 'Une notification seulement quand c\'est utile près de toi. Tu peux l\'arrêter quand tu veux dans Paramètres.',
      body: (
        <div className="space-y-2">
          <button type="button" disabled={busy || pushOk} onClick={enablePush} className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black text-sm font-black disabled:opacity-60 flex items-center justify-center gap-2">
            {pushOk ? <><Check className="w-4 h-4" /> Activé</> : busy ? 'En cours…' : 'Activer les notifications'}
          </button>
          {pushMsg && <p className="text-xs text-gray-700 dark:text-gray-300">{pushMsg}</p>}
        </div>
      )
    },
    {
      icon: <MapIcon className="w-7 h-7 text-[#8A6A12] dark:text-[#D4AF37]" />,
      title: 'Découvre la carte',
      text: 'Elle montre ce qui est signalé autour de toi, en direct. Tu peux simplement regarder.',
      body: (
        <button type="button" onClick={() => { finish(); onOpenMap(); }} className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black text-sm font-black">Voir la carte</button>
      )
    }
  ];
  const cur = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[9500] flex flex-col bg-white dark:bg-[#0B1020]" role="dialog" aria-modal="true" aria-label="Bienvenue sur AfriSOS" data-testid="welcome-fullpage">
      <div className="flex items-center justify-between px-5 pt-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#8A6A12] dark:text-[#D4AF37]">Bienvenue · étape {step + 1}/{steps.length}</p>
        <button type="button" onClick={finish} className="min-h-[44px] px-3 text-sm font-bold text-gray-600 dark:text-gray-300 underline">Passer</button>
      </div>
      <div className="flex-1 w-full max-w-md mx-auto flex flex-col justify-center px-6 space-y-6 overflow-y-auto">
        <div className="w-16 h-16 rounded-3xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center">{cur.icon}</div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-white">{cur.title}</h2>
        <p className="text-base text-gray-700 dark:text-gray-300">{cur.text}</p>
        {cur.body}
      </div>
      <div className="w-full max-w-md mx-auto px-6 pb-8 pt-3 space-y-4">
        <div className="flex items-center justify-center gap-2" aria-hidden="true">
          {steps.map((_, i) => (
            <span key={i} className={`h-2 rounded-full transition-all ${i === step ? 'w-6 bg-[#D4AF37]' : 'w-2 bg-gray-300 dark:bg-gray-600'}`} />
          ))}
        </div>
        <div className="flex items-center justify-between">
          <button type="button" onClick={finish} className="min-h-[44px] text-sm text-gray-600 dark:text-gray-400 underline">Plus tard</button>
          {!last
            ? <button type="button" onClick={() => setStep(step + 1)} className="min-h-[44px] px-5 rounded-2xl bg-[#D4AF37] text-black text-sm font-black">{step === 0 ? 'Continuer' : 'Suivant'} →</button>
            : <button type="button" onClick={finish} className="min-h-[44px] px-5 rounded-2xl bg-[#D4AF37] text-black text-sm font-black">Terminer</button>}
        </div>
      </div>
    </div>
  );
};
