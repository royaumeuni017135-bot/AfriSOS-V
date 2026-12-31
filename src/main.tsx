import {StrictMode, Suspense, lazy} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
const ProApp = lazy(() => import('./ProApp.tsx'));
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { purgeLocalTestItems } from './utils/storageCleanup.ts';
import './index.css';
import { initReduceMotion } from './utils/reduceMotion.ts';
import { loadDeferredStyles } from './utils/deferredStyles.ts';
import { installFriendlyFetchErrors } from './utils/networkErrors.ts';
import { initFounderHostRedirect } from './utils/founderHostRedirect.ts';
installFriendlyFetchErrors();
initFounderHostRedirect();
initReduceMotion();
loadDeferredStyles();

// Purge tout reliquat de publication/signalement de test en cache local
purgeLocalTestItems();

// Capture beforeinstallprompt early to avoid missing it before React mounts
(window as any).deferredPWAInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  (window as any).deferredPWAInstallPrompt = e;
  window.dispatchEvent(new CustomEvent('pwa-prompt-captured'));
});

// Intercept benign Vite dev server HMR WebSocket rejections in sandboxed container preview
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason?.message || String(event.reason || '');
  if (
    import.meta.env.DEV && (
    reason.includes('WebSocket') ||
    reason.includes('websocket') ||
    reason.includes('closed without opened'))
  ) {
    event.preventDefault();
  }
});

// Espace Pro : entrée légère à part (adresse /espace-pro), sans charger le reste de l'application
const isProPage = /^\/espace-pro(\/|$)/i.test(window.location.pathname);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {isProPage ? <Suspense fallback={null}><ProApp /></Suspense> : <App />}
    </ErrorBoundary>
  </StrictMode>,
);
