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
        if (d.welcomePending && alive) setShow(true);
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
    setBusy(true); setPushMsg('');
    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken() : undefined;
      const res = await PushNotificationService.subscribeToPush(userId || uid || '', idToken);
      if (res.success) { setPushOk(true); setPushMsg('C\'est activé. Tu recevras les alertes importantes.'); }
      else setPushMsg(res.error ? 'Impossible pour le moment. Tu pourras réessayer dans Paramètres.' : 'Tu pourras les activer plus tard dans Paramètres.');
    } catch {
      setPushMsg('Impossible pour le moment. Tu pourras réessayer dans Paramètres.');
    }
    setBusy(false);
  };

  const steps = [
    {
      icon: <MapPin className="w-7 h-7 text-[#D4AF37]" />,
      title: 'Choisis ton quartier',
      text: 'Pour voir ce qui se passe près de chez toi. Tu peux le changer quand tu veux.',
      body: (
        <div className="space-y-2">
          <p className="text-sm font-bold text-white">Zone actuelle : {cityName}</p>
          <button type="button" onClick={onOpenZoneSelector} className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black text-sm font-black">Choisir ma zone</button>
        </div>
      )
    },
    {
      icon: <Bell className="w-7 h-7 text-[#D4AF37]" />,
      title: 'Reçois les alertes importantes',
      text: 'Une notification seulement quand c\'est utile près de toi. Tu peux l\'arrêter quand tu veux dans Paramètres.',
      body: (
        <div className="space-y-2">
          <button type="button" disabled={busy || pushOk} onClick={enablePush} className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black text-sm font-black disabled:opacity-60 flex items-center justify-center gap-2">
            {pushOk ? <><Check className="w-4 h-4" /> Activé</> : 'Activer les notifications'}
          </button>
          {pushMsg && <p className="text-xs text-gray-300">{pushMsg}</p>}
        </div>
      )
    },
    {
      icon: <MapIcon className="w-7 h-7 text-[#D4AF37]" />,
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
    <div className="fixed inset-0 z-[9500] flex items-end sm:items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Bienvenue sur AfriSOS">
      <div className="w-full max-w-sm rounded-3xl bg-[#0B1020] border border-[#D4AF37]/30 p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#D4AF37]">Bienvenue · étape {step + 1}/{steps.length}</p>
          <button type="button" onClick={finish} aria-label="Fermer" className="p-1 text-gray-400"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex items-center gap-3">{cur.icon}<h2 className="text-lg font-black text-white">{cur.title}</h2></div>
        <p className="text-sm text-gray-300">{cur.text}</p>
        {cur.body}
        <div className="flex items-center justify-between pt-1">
          <button type="button" onClick={finish} className="text-xs text-gray-400 underline">Plus tard</button>
          {!last && <button type="button" onClick={() => setStep(step + 1)} className="text-sm font-bold text-[#D4AF37]">{step === 0 ? 'Continuer' : 'Passer'} →</button>}
        </div>
      </div>
    </div>
  );
};
