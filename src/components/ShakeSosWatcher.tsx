import { useEffect } from 'react';
import { isShakeSosOn, sendDiscreetSos, canSendDiscreetSos } from '../services/DiscreetSosService';

/**
 * Option « secousse » (désactivée par défaut) : 8 grosses secousses en 4 secondes, application ouverte,
 * déclenchent le SOS silencieux. Pause de 2 minutes ensuite.
 */
const SPIKE = 30;          // m/s² (secousse très forte, au-dessus de la marche ou d'un bus)
const NEEDED = 8;
const WINDOW_MS = 4000;
const MIN_GAP_MS = 120;
const COOLDOWN_MS = 120000;

export const ShakeSosWatcher = () => {
  useEffect(() => {
    let spikes: number[] = [];
    let lastSpike = 0;
    let cooldownUntil = 0;
    let attached = false;

    const onMotion = (e: DeviceMotionEvent) => {
      if (document.visibilityState !== 'visible') return;
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      const mag = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
      const now = Date.now();
      if (mag < SPIKE || now - lastSpike < MIN_GAP_MS) return;
      lastSpike = now;
      spikes = [...spikes.filter((t) => now - t < WINDOW_MS), now];
      if (spikes.length >= NEEDED && now > cooldownUntil && canSendDiscreetSos()) {
        spikes = [];
        cooldownUntil = now + COOLDOWN_MS;
        void sendDiscreetSos().catch(() => {});
      }
    };

    const sync = () => {
      const want = isShakeSosOn();
      if (want && !attached) { window.addEventListener('devicemotion', onMotion); attached = true; }
      if (!want && attached) { window.removeEventListener('devicemotion', onMotion); attached = false; }
    };
    sync();
    window.addEventListener('afrisos-shake-sos-changed', sync);
    return () => {
      window.removeEventListener('afrisos-shake-sos-changed', sync);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, []);
  return null;
};
