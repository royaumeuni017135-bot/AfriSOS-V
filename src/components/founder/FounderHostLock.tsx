import React, { useState } from 'react';

/** Seul écran visible sur l'adresse Fondateur quand le compte n'est pas (encore) le Fondateur : jamais l'application des utilisateurs. */
export const FounderHostLock: React.FC<{ signedIn: boolean; onSignIn: () => Promise<void> | void; onSignOut: () => void }> = ({ signedIn, onSignIn, onSignOut }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { await onSignIn(); } catch (e: any) { setErr(e?.message || 'Connexion impossible.'); } finally { setBusy(false); }
  };
  return (
    <div data-testid="founder-host-lock" style={{ position: 'fixed', inset: 0, background: '#0B0B10', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 9999 }}>
      <div style={{ maxWidth: 360, width: '100%', textAlign: 'center' }}>
        <img src="/icons/founder-portal-192.png" alt="" width={96} height={96} style={{ borderRadius: 24, margin: '0 auto 16px' }} />
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#D4AF37' }}>AfriSOS FoundPort</h1>
        <p style={{ fontSize: 14, marginTop: 8, opacity: 0.85 }}>
          {signedIn ? 'Ce compte n\'a pas accès à cette porte.' : 'Porte privée. Connecte-toi avec le compte Fondateur.'}
        </p>
        {err && <p style={{ fontSize: 13, marginTop: 12, color: '#fca5a5' }}>{err}</p>}
        {signedIn ? (
          <button type="button" onClick={onSignOut} style={{ marginTop: 20, minHeight: 48, width: '100%', borderRadius: 14, background: '#374151', color: '#ffffff', fontSize: 15, fontWeight: 700 }}>
            Se déconnecter
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={go} style={{ marginTop: 20, minHeight: 48, width: '100%', borderRadius: 14, background: '#D4AF37', color: '#000000', fontSize: 15, fontWeight: 800 }}>
            {busy ? '...' : 'Continuer avec Google'}
          </button>
        )}
      </div>
    </div>
  );
};
