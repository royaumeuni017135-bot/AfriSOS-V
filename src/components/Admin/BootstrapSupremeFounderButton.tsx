import React, { useState, useEffect } from 'react';
import { auth } from '../../config/firebase';

export const BootstrapSupremeFounderButton: React.FC = () => {
  const [eligible, setEligible] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [secret, setSecret] = useState<string>('');
  const [showInput, setShowInput] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    let isMounted = true;
    const checkEligibility = async () => {
      try {
        const user = auth.currentUser;
        if (!user) {
          if (isMounted) setEligible(false);
          return;
        }
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/bootstrap-status', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        const rawText = await res.text();
        let data: any = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
        if (isMounted) {
          setEligible(data?.eligible === true);
        }
      } catch (_e) {
        if (isMounted) setEligible(false);
      }
    };

    checkEligibility();
    const unsub = auth.onAuthStateChanged(() => {
      checkEligibility();
    });
    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  if (!eligible) return null;

  const handleActivate = async () => {
    if (!secret.trim()) {
      setErrorMsg('Veuillez saisir le secret de bootstrap.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Utilisateur non connecté.');

      const token = await user.getIdToken();
      const res = await fetch('/api/admin/bootstrap-supreme-founder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          bootstrapSecret: secret.trim()
        })
      });

      const rawText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        const preview = rawText.substring(0, 150);
        throw new Error(`Réponse inattendue du serveur (HTTP ${res.status}): ${preview}`);
      }

      if (!res.ok || !data?.success) {
        throw new Error(data?.message || data?.error || `Échec du bootstrap (HTTP ${res.status})`);
      }

      setStatusMsg('Droits de Fondateur Suprême attribués ! Rafraîchissement du jeton...');
      await user.getIdToken(true);
      setStatusMsg('Jeton rafraîchi avec succès ! Réinitialisation des droits terminée.');
      setTimeout(() => {
        setEligible(false);
      }, 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erreur lors de l’activation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '16px', background: '#1e293b', color: '#fff', borderRadius: '8px', margin: '16px 0' }}>
      <h3 style={{ margin: '0 0 8px 0', fontSize: '16px', fontWeight: 'bold' }}>Bootstrapper Fondateur Suprême (Temporaire)</h3>
      {!showInput ? (
        <button
          onClick={() => setShowInput(true)}
          style={{ padding: '8px 16px', background: '#e11d48', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
        >
          Activer droits fondateur suprême
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '400px' }}>
          <input
            type="password"
            placeholder="Saisir BOOTSTRAP_SECRET"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            style={{ padding: '8px', borderRadius: '4px', border: '1px solid #475569', background: '#0f172a', color: '#fff' }}
          />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={handleActivate}
              disabled={loading}
              style={{ padding: '8px 16px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
            >
              {loading ? 'Activation...' : 'Valider'}
            </button>
            <button
              onClick={() => setShowInput(false)}
              disabled={loading}
              style={{ padding: '8px 16px', background: '#64748b', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
            >
              Annuler
            </button>
          </div>
          {statusMsg && <div style={{ color: '#4ade80', fontSize: '14px' }}>{statusMsg}</div>}
          {errorMsg && <div style={{ color: '#f87171', fontSize: '14px' }}>{errorMsg}</div>}
        </div>
      )}
    </div>
  );
};
