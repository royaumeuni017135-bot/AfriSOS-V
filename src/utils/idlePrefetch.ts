import { canPrefetchInBackground } from './dataSaver';

/**
 * Charge les écrans lourds un par un, en arrière-plan, quand le téléphone est au repos.
 * - Un seul à la fois, avec une pause entre deux (jamais de rafale).
 * - Arrêt si économie de données / connexion très lente / app en arrière-plan.
 * - Une erreur n'est jamais affichée : au pire l'écran se chargera à l'ouverture, comme avant.
 */
let started = false;

type Loader = () => Promise<unknown>;

function whenIdle(cb: () => void, timeout: number) {
  const w: any = window;
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(cb, { timeout });
  else setTimeout(cb, Math.min(timeout, 1500));
}

export function startIdlePrefetch(loaders: Loader[], opts: { startDelayMs?: number; gapMs?: number } = {}): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const startDelay = opts.startDelayMs ?? 4000;
  const gap = opts.gapMs ?? 1200;
  let i = 0;

  const next = () => {
    if (i >= loaders.length) return;
    if (!canPrefetchInBackground()) {
      // On réessaie plus tard (l'app peut revenir au premier plan ou le réseau s'améliorer).
      setTimeout(() => whenIdle(next, 5000), 15000);
      return;
    }
    const load = loaders[i++];
    Promise.resolve()
      .then(load)
      .catch(() => { /* silencieux */ })
      .finally(() => setTimeout(() => whenIdle(next, 5000), gap));
  };

  setTimeout(() => whenIdle(next, 5000), startDelay);
}
