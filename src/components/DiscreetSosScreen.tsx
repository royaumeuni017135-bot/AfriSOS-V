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

function useGestures(onGesture: () => void, onProgress?: (p: { taps: number; holdMs: number }) => void) {
  const taps = React.useRef<number[]>([]);
  const timer = React.useRef<number | null>(null);
  const down = React.useRef(false);
  const lastDown = React.useRef(0);
  const cb = React.useRef(onGesture);
  cb.current = onGesture;
  const prog = React.useRef(onProgress);
  prog.current = onProgress;
  const ticker = React.useRef<number | null>(null);
  const stopTicker = () => { if (ticker.current) { window.clearInterval(ticker.current); ticker.current = null; } };

  const clear = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };
  const release = React.useCallback(() => { down.current = false; clear(); stopTicker(); prog.current?.({ taps: taps.current.length, holdMs: 0 }); }, []);

  // Le doigt touche l'écran. On compte les appuis dès le contact (pas au relâchement) : 3 appuis rapides marchent
  // même si Android perd un « relâchement ». Un appui long de 3 s déclenche aussi, même si Android annule l'événement
  // au bout d'une demi-seconde (menu de l'appui long) : on n'arrête que quand le doigt est vraiment levé.
  const press = React.useCallback(() => {
    const now = Date.now();
    if (now - lastDown.current < 40) return; // pointerdown + touchstart = un seul contact
    lastDown.current = now;
    down.current = true;
    clear();
    taps.current = [...taps.current.filter((t) => now - t < TAP_WINDOW_MS), now];
    prog.current?.({ taps: taps.current.length, holdMs: 0 });
    if (taps.current.length >= 3) { taps.current = []; cb.current(); return; }
    stopTicker();
    if (prog.current) {
      const t0 = Date.now();
      ticker.current = window.setInterval(() => prog.current?.({ taps: taps.current.length, holdMs: Date.now() - t0 }), 150);
    }
    timer.current = window.setTimeout(() => {
      timer.current = null;
      stopTicker();
      if (down.current) { taps.current = []; cb.current(); }
    }, LONG_PRESS_MS);
  }, []);

  React.useEffect(() => {
    const up = () => release();
    window.addEventListener('pointerup', up, true);
    window.addEventListener('touchend', up, true);
    window.addEventListener('mouseup', up, true);
    window.addEventListener('blur', up);
    document.addEventListener('visibilitychange', up);
    return () => {
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('touchend', up, true);
      window.removeEventListener('mouseup', up, true);
      window.removeEventListener('blur', up);
      document.removeEventListener('visibilitychange', up);
      clear();
      stopTicker();
    };
  }, [release]);

  return { onPointerDown: press, onTouchStart: press };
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

const SetupPage: React.FC<{ onStart: () => void; onActivated: () => void }> = ({ onStart, onActivated }) => {
  const [justActivated, setJustActivated] = React.useState(false);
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

  const [live, setLive] = React.useState({ taps: 0, holdMs: 0 });
  const g = useGestures(() => setRecognized((n) => n + 1), setLive);
  const logged = !loading && !!firebaseUser && !isGuest;
  const ready = logged && contacts > 0 && sosSub.active;

  return (
    <div
      className="fixed inset-0 overflow-y-auto overscroll-contain bg-[#0A0A0A] text-gray-100 p-5 pb-32 space-y-4"
      style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      data-testid="discreet-setup"
    >
      <h1 className="text-lg font-black text-[#D4AF37]">Mode discret</h1>
      <p className="text-sm text-gray-300">
        Un faux bloc-notes (écran noir) qui envoie ton SOS <b>en silence</b> : <b>3 appuis rapides</b> ou <b>un appui long de 3 secondes</b>.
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
          {practice ? (
            <span className="text-center space-y-1">
              <span className="block">Appuis rapides : <b>{Math.min(live.taps, 3)} / 3</b></span>
              <span className="block">Appui long : <b>{(Math.min(live.holdMs, 3000) / 1000).toFixed(1)} s / 3 s</b></span>
              <span className="block text-green-400">Gestes reconnus : <b>{recognized}</b></span>
            </span>
          ) : 'Touche ici pour commencer l’essai'}
        </div>
      </div>

      <button
        type="button"
        disabled={!ready}
        onClick={() => { onActivated(); setJustActivated(true); }}
        data-testid="discreet-arm"
        className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#171513] font-black disabled:opacity-40"
      >
        Activer le mode discret
      </button>
      {!ready && <p className="text-xs text-amber-300">Corrige les points ❌ ci-dessus avant d'activer.</p>}
      {justActivated && (
        <div className="space-y-3" data-testid="discreet-activated">
          <p className="text-sm font-bold text-green-400">✅ Mode discret activé.</p>
          <HomeScreenHelp />
          <button type="button" onClick={onStart} data-testid="discreet-open-black" className="w-full min-h-[48px] rounded-xl bg-white text-[#171513] font-black">
            Ouvrir l'écran noir
          </button>
        </div>
      )}
      {!justActivated && <HomeScreenHelp />}
      <a href="/" className="block text-center min-h-[44px] leading-[44px] text-sm text-gray-300 underline">Retour à l'application</a>
    </div>
  );
};

function useNeutralIdentity() {
  React.useEffect(() => {
    // Quand on ajoute cette page à l'écran d'accueil, elle doit s'appeler « Notes » et avoir l'icône de bloc-notes
    document.title = 'Notes';
    // Si la page vient du cache du téléphone, on remet quand même le manifeste « Notes » (nom + icône à l'installation)
    let man = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!man) { man = document.createElement('link'); man.rel = 'manifest'; document.head.appendChild(man); }
    if (!man.href.endsWith('/notes-manifest.json')) man.href = '/notes-manifest.json';
    const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
    for (const rel of rels) {
      let el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!el) { el = document.createElement('link'); el.rel = rel; document.head.appendChild(el); }
      el.href = '/icons/discreet-notes-192.png';
      el.type = 'image/png';
      el.removeAttribute('sizes');
    }
  }, []);
}

const Step: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => (
  <div className="flex items-start gap-2.5">
    <span className="shrink-0 w-7 h-7 rounded-full bg-[#D4AF37] text-[#171513] text-sm font-black flex items-center justify-center" aria-hidden="true">{n}</span>
    <div className="min-w-0 flex-1 text-xs text-gray-200 pt-1">{children}</div>
  </div>
);

const HomeScreenHelp: React.FC = () => {
  const address = `${window.location.origin}/notes`;
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* copie impossible : l'adresse reste affichée */ }
  };
  return (
    <div className="rounded-xl border border-gray-700 p-3 space-y-3" data-testid="discreet-homescreen-help">
      <p className="text-sm font-bold">Mettre « Notes » sur ton écran d'accueil</p>
      <Step n={1}>
        <p className="font-bold">Copie l'adresse</p>
        <p className="mt-1 text-[11px] break-all font-mono text-gray-300 bg-black/40 rounded-lg p-2" data-testid="discreet-address">{address}</p>
        <button type="button" onClick={copy} className="mt-1.5 w-full min-h-[44px] rounded-xl border border-gray-600 text-sm font-bold text-gray-100">
          {copied ? 'Adresse copiée ✓' : 'Copier l\'adresse'}
        </button>
      </Step>
      <Step n={2}>
        <p className="font-bold">Ouvre Chrome et installe</p>
        <p className="text-gray-300">Ouvre <b>Chrome</b> (pas l'application AfriSOS), colle l'adresse, puis touche <b>⋮</b> puis <b>« Installer l'application »</b>. Elle s'appelle <b>Notes</b> toute seule.</p>
      </Step>
      <Step n={3}>
        <p className="font-bold">Ouvre Notes en cas de danger</p>
        <p className="text-gray-300">Écran noir. <b>3 appuis rapides</b> ou <b>appui long de 3 secondes</b> : l'alerte part, sans bruit.</p>
      </Step>
      <p className="text-[11px] text-gray-400">Autre façon : appui long sur l'icône AfriSOS, puis « Notes ». Si l'icône garde le logo AfriSOS, retire-la et recommence.</p>
    </div>
  );
};

export const DiscreetSosScreen: React.FC = () => {
  useNeutralIdentity();
  const forceSetup = React.useMemo(() => new URLSearchParams(window.location.search).get('setup') === '1', []);
  const [armed, setArmed] = React.useState<boolean>(() => !forceSetup && isDiscreetArmed());
  if (armed) return <BlackScreen />;
  return <SetupPage onActivated={() => setDiscreetArmed(true)} onStart={() => setArmed(true)} />;
};
