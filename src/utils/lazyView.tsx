import React from 'react';

/**
 * Chargement à la demande d'un écran (allègement du démarrage de l'app).
 * - L'écran n'est téléchargé que lorsqu'on l'ouvre.
 * - Un petit indicateur s'affiche pendant le chargement (l'écran en cours n'est pas démonté).
 * - Si le fichier n'est plus disponible (nouvelle version déployée), la page se recharge UNE fois.
 */
const RELOAD_FLAG = 'afrisos_lazy_reload_once';

function ViewLoadingFallback() {
  return (
    <div className="flex min-h-[40vh] w-full items-center justify-center" role="status" aria-live="polite">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#D4AF37] border-t-transparent" />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}

export function lazyView<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>
): React.ComponentType<React.ComponentProps<T>> {
  const LazyComponent = React.lazy(async () => {
    try {
      const mod = await loader();
      try { sessionStorage.removeItem(RELOAD_FLAG); } catch {}
      return mod;
    } catch (err) {
      let alreadyReloaded = false;
      try {
        alreadyReloaded = sessionStorage.getItem(RELOAD_FLAG) === '1';
        if (!alreadyReloaded) sessionStorage.setItem(RELOAD_FLAG, '1');
      } catch {}
      if (!alreadyReloaded && typeof window !== 'undefined') {
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw err;
    }
  });

  const Wrapped: React.FC<any> = (props) => (
    <React.Suspense fallback={<ViewLoadingFallback />}>
      <LazyComponent {...props} />
    </React.Suspense>
  );
  return Wrapped as React.ComponentType<React.ComponentProps<T>>;
}
