import React, { useState } from 'react';
import { FounderSecurityService } from '../../services/founderSecurityService';

/** Adresse Fondateur : après Google, code personnel masqué (créé la 1re fois, demandé ensuite), avant les énigmes. */
export const FounderHostPasscodeGate: React.FC<{ onOk: () => void; onSignOut: () => void }> = ({ onOk, onSignOut }) => {
  const creating = !FounderSecurityService.hasFounderPasscode();
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!code.trim()) { setErr('Saisis ton code.'); return; }
    setBusy(true);
    try {
      if (creating) {
        if (code.trim().length < 6) { setErr('Le code doit avoir au moins 6 caractères.'); return; }
        if (code !== confirm) { setErr('Les deux codes ne sont pas identiques.'); return; }
        const r = await FounderSecurityService.setupFounderPasscode(code);
        if (!r.success) { setErr(r.error || 'Enregistrement impossible.'); return; }
      } else {
        const ok = await FounderSecurityService.verifyFounderPasscode(code);
        if (!ok) { setErr('Code incorrect.'); return; }
      }
      FounderSecurityService.setSession2FAAuthenticated(true);
      onOk();
    } catch (ex: any) {
      setErr(ex?.message || 'Erreur.');
    } finally {
      setBusy(false);
    }
  };

  const field: React.CSSProperties = { width: '100%', minHeight: 48, borderRadius: 12, padding: '0 14px', fontSize: 16, background: '#14110A', color: '#ffffff', border: '1px solid #D4AF37' };
  return (
    <div data-testid="founder-host-passcode" style={{ position: 'fixed', inset: 0, background: '#0A0804', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 9999 }}>
      <form onSubmit={submit} style={{ maxWidth: 360, width: '100%', textAlign: 'center' }}>
        <img src="/icons/founder-portal-v2-192.png" alt="" width={80} height={80} style={{ borderRadius: 20, margin: '0 auto 12px' }} />
        <h1 style={{ fontSize: 20, fontWeight: 800, color: '#D4AF37' }}>AfriSOS FoundPort</h1>
        <p style={{ fontSize: 14, marginTop: 8, opacity: 0.85 }}>
          {creating ? 'Crée ton code personnel (6 caractères minimum).' : 'Saisis ton code personnel.'}
        </p>
        <input type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code" style={{ ...field, marginTop: 16 }} data-testid="founder-host-code" />
        {creating && (
          <input type="password" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirme le code" style={{ ...field, marginTop: 10 }} />
        )}
        {err && <p style={{ fontSize: 13, marginTop: 10, color: '#fca5a5' }}>{err}</p>}
        <button type="submit" disabled={busy} style={{ marginTop: 16, minHeight: 48, width: '100%', borderRadius: 14, background: '#D4AF37', color: '#000000', fontSize: 15, fontWeight: 800 }}>
          {busy ? '...' : (creating ? 'Créer le code' : 'Valider')}
        </button>
        <button type="button" onClick={onSignOut} style={{ marginTop: 10, minHeight: 44, width: '100%', borderRadius: 14, background: '#374151', color: '#ffffff', fontSize: 14, fontWeight: 700 }}>
          Se déconnecter
        </button>
      </form>
    </div>
  );
};
