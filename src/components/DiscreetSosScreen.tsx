import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useSubFeature } from '../context/ModuleRegistryContext';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { auth } from '../config/firebase';
import {
  sendDiscreetSos,
  isDiscreetArmed,
  setDiscreetArmed,
} from '../services/DiscreetSosService';

/**
 * Écran du MODE DISCRET (ouvert par le raccourci « Notes » : /?discreet=1).
 * - Écran noir, aucun texte, aucun son, aucune vibration.
 * - 3 appuis rapides OU un appui long (3 secondes) = SOS silencieux.
 * - Première ouverture (ou ?setup=1) : page de préparation avec vérifications et essai sans envoi.
 */
const TAP_WINDOW_MS = 1500;
const LONG_PRESS_MS = 3000;

async function waitForAuth(maxMs = 8000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    if (auth?.currentUser) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return !!auth?.currentUser;
}

function useGestures(onGesture: () => void) {
  const taps = React.useRef<number[]>([]);
  const timer = React.useRef<number | null>(null);
  const firedByHold = React.useRef(false);

  const clear = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };

  const onPointerDown = () => {
    firedByHold.current = false;
    clear();
    timer.current = window.setTimeout(() => { firedByHold.current = true; taps.current = []; onGesture(); }, LONG_PRESS_MS);
  };
  const onPointerUp = () => {
    clear();
    if (firedByHold.current) return;
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < TAP_WINDOW_MS), now];
    if (taps.current.length >= 3) { taps.current = []; onGesture(); }
  };
  return { onPointerDown, onPointerUp, onPointerCancel: clear, onPointerLeave: clear };
}

const BlackScreen: React.FC = () => {
  const busy = React.useRef(false);
  const trigger = React.useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (await waitForAuth()) await sendDiscreetSos();
    } catch { /* silence total */ }
    finally { window.setTimeout(() => { busy.current = false; }, 20000); }
  }, []);
  const g = useGestures(trigger);
  return (
    <div
      {...g}
      onContextMenu={(e) => e.preventDefault()}
      data-testid="discreet-black-screen"
      style={{ position: 'fixed', inset: 0, background: '#000', touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
    />
  );
};

const Check: React.FC<{ ok: boolean | null; label: string }> = ({ ok, label }) => (
  <li className="flex items-start gap-2 text-sm">
    <span aria-hidden="true">{ok === null ? '…' : ok ? '✅' : '❌'}</span>
    <span>{label}</span>
  </li>
);

const SetupPage: React.FC<{ onStart: () => void }> = ({ onStart }) => {
  const { firebaseUser, isGuest, loading } = useAuth();
  const sosSub = useSubFeature('sos_trigger');
  const [gps, setGps] = React.useState<boolean | null>(null);
  const [practice, setPractice] = React.useState(false);
  const [recognized, setRecognized] = React.useState(0);
  const contacts = EmergencyContactRepository.getAll().length;

  React.useEffect(() => {
    try {
      (navigator as any).permissions?.query({ name: 'geolocation' }).then((r: any) => setGps(r.state === 'granted')).catch(() => setGps(null));
    } catch { setGps(null); }
  }, []);

  const g = useGestures(() => setRecognized((n) => n + 1));
  const logged = !loading && !!firebaseUser && !isGuest;
  const ready = logged && contacts > 0 && sosSub.active;

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-gray-100 p-5 space-y-4" data-testid="discreet-setup">
      <h1 className="text-lg font-black text-[#D4AF37]">Mode discret</h1>
      <p className="text-sm text-gray-300">
        Écran noir sans aucun texte. <b>3 appuis rapides</b> ou <b>un appui long de 3 secondes</b> envoient ton SOS
        en silence (même alerte que le SOS normal, sans son, sans vibration, sans message).
      </p>
      <ul className="space-y-2">
        <Check ok={loading ? null : logged} label="Tu es connecté(e) à ton compte" />
        <Check ok={contacts > 0} label={`Contacts de confiance enregistrés : ${contacts}`} />
        <Check ok={sosSub.active} label="La fonction SOS est active" />
        <Check ok={gps} label="Position (GPS) autorisée pour AfriSOS (sinon l'alerte part sans position)" />
      </ul>
      <p className="text-xs text-gray-400">
        Il faut du réseau pour que l'alerte parte : sans réseau, elle est renvoyée dès que le réseau revient (écran ouvert).
        Le téléphone doit être déverrouillé.
      </p>

      <div className="rounded-xl border border-gray-700 p-3 space-y-2">
        <p className="text-sm font-bold">Essai sans rien envoyer</p>
        <div
          {...(practice ? g : {})}
          onClick={() => setPractice(true)}
          className="min-h-[120px] rounded-lg bg-black border border-gray-700 flex items-center justify-center text-xs text-gray-400 select-none"
          style={{ touchAction: 'manipulation' }}
        >
          {practice ? `Fais le geste ici. Gestes reconnus : ${recognized}` : 'Touche ici pour commencer l’essai'}
        </div>
      </div>

      <button
        type="button"
        disabled={!ready}
        onClick={onStart}
        data-testid="discreet-arm"
        className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#171513] font-black disabled:opacity-40"
      >
        Activer le mode discret
      </button>
      {!ready && <p className="text-xs text-amber-300">Corrige les points ❌ ci-dessus avant d'activer.</p>}
      <a href="/" className="block text-center min-h-[44px] leading-[44px] text-sm text-gray-300 underline">Retour à l'application</a>
    </div>
  );
};

export const DiscreetSosScreen: React.FC = () => {
  const forceSetup = React.useMemo(() => new URLSearchParams(window.location.search).get('setup') === '1', []);
  const [armed, setArmed] = React.useState<boolean>(() => !forceSetup && isDiscreetArmed());
  if (armed) return <BlackScreen />;
  return <SetupPage onStart={() => { setDiscreetArmed(true); setArmed(true); }} />;
};
