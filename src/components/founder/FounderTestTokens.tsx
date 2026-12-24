import React, { useEffect, useState } from 'react';
import { doc, getFirestore, onSnapshot } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { FlaskConical, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { FounderSecurityService } from '../../services/founderSecurityService';
import { FounderTestTokensService } from '../../services/communityService';

/**
 * Bouton Fondateur Suprême : se donner des jetons pour tester l'application.
 * Double code : le code Fondateur de ce navigateur ET un code serveur (vérifié par le serveur, jamais stocké en clair).
 * Le serveur refuse tout si l'interrupteur FOUNDER_TEST_TOKENS_ENABLED n'est pas activé (donc rien en Production).
 */
export const FounderTestTokens: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [whyNot, setWhyNot] = useState('');
  const [codeSet, setCodeSet] = useState(false);
  const [amount, setAmount] = useState('10000');
  const [localCode, setLocalCode] = useState('');
  const [serverCode, setServerCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // Solde de test : registre séparé (users/{uid}/tokenWallet/test), jamais mélangé au solde réel
  const [testBalance, setTestBalance] = useState<number | null>(null);
  useEffect(() => {
    let unsub: (() => void) | null = null;
    try {
      const uid = getAuth().currentUser?.uid;
      if (!uid) return;
      unsub = onSnapshot(doc(getFirestore(), 'users', uid, 'tokenWallet', 'test'), (snap) => {
        setTestBalance(snap.exists() ? Math.max(0, Math.floor(Number((snap.data() as any)?.balance) || 0)) : 0);
      }, () => setTestBalance(null));
    } catch { /* sans effet */ }
    return () => { if (unsub) unsub(); };
  }, []);

  const openPanel = async () => {
    setOpen(true); setMsg('');
    try { const s = await FounderTestTokensService.status(); setAvailable(true); setCodeSet(s.codeSet); }
    catch (e: any) {
      setAvailable(false);
      const m = String(e?.message || '');
      setWhyNot(
        m === 'Non disponible.' ? "Pas activé sur ce site : dans Render (ce site), ajoute FOUNDER_TEST_TOKENS_ENABLED = true puis redéploie."
        : m.startsWith('Réservé') ? "Ton compte n'est pas reconnu comme Fondateur Suprême sur ce site."
        : m || 'Indisponible pour le moment.'
      );
    }
  };
  const create = async () => {
    setBusy(true); setMsg('');
    try { await FounderTestTokensService.setCode(newCode); setCodeSet(true); setNewCode(''); setMsg('Code serveur créé. Garde-le bien, il ne sera plus affiché.'); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const give = async () => {
    setBusy(true); setMsg('');
    try {
      if (!(await FounderSecurityService.verifyFounderPasscode(localCode))) { setMsg('Code Fondateur du navigateur incorrect.'); return; }
      const r = await FounderTestTokensService.credit(Math.floor(Number(amount)), serverCode);
      setMsg(`✅ ${Number(r.amount).toLocaleString('fr-FR')} jetons ajoutés à ton registre de test (séparé du solde réel). Solde de test : ${Number(r.newBalance).toLocaleString('fr-FR')}.`);
      setLocalCode(''); setServerCode('');
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const resetTest = async () => {
    if (!window.confirm('Remettre ton solde de test à zéro ? Ton solde réel ne change pas.')) return;
    setBusy(true); setMsg('');
    try {
      if (!(await FounderSecurityService.verifyFounderPasscode(localCode))) { setMsg('Code Fondateur du navigateur incorrect.'); return; }
      const r = await FounderTestTokensService.reset(serverCode);
      setMsg(`✅ Solde de test remis à zéro (${Number(r.removed).toLocaleString('fr-FR')} jetons retirés).`);
      setLocalCode(''); setServerCode('');
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <button type="button" onClick={openPanel} data-testid="founder-test-tokens" aria-label="Me donner des jetons (test Fondateur)" className="shrink-0 min-h-[48px] px-4 rounded-2xl border border-dashed border-[#D4AF37]/60 flex items-center justify-center gap-2 text-sm font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer">
        <FlaskConical className="w-4 h-4" aria-hidden="true" /> Jetons test{testBalance ? ` · ${testBalance.toLocaleString('fr-FR')}` : ''}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/60 backdrop-blur-lg p-4" role="dialog" aria-modal="true" aria-label="Jetons de test" data-testid="founder-test-tokens-popup" onClick={() => setOpen(false)}>
          <div className="w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#12182B] border border-[#D4AF37]/50 p-4 space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-gray-900 dark:text-white">Me donner des jetons (test)</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-gray-900 dark:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
      <p className="text-xs font-bold text-gray-900 dark:text-white" data-testid="founder-test-balance">Solde de test (à part) : {testBalance === null ? '…' : testBalance.toLocaleString('fr-FR')} jetons</p>
      {available === false && <p className="text-xs text-gray-700 dark:text-gray-200" data-testid="founder-test-tokens-why">{whyNot || 'Indisponible pour le moment.'}</p>}
      {available && (
        <div className="space-y-2">
          {!codeSet ? (
            <>
              <p className="text-xs text-gray-700 dark:text-gray-200">Crée ton code serveur (10 caractères minimum, lettres et chiffres). Il est stocké chiffré, personne ne peut le relire.</p>
              <input type="password" value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="Nouveau code serveur" autoComplete="off" className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 bg-transparent px-3 text-sm" />
              <button type="button" disabled={busy} onClick={create} className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#171513] font-black text-sm cursor-pointer disabled:opacity-60">Créer le code serveur</button>
            </>
          ) : (
            <>
              <input type="number" inputMode="numeric" min={1} max={1000000000} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Nombre de jetons (max 1 milliard)" className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 bg-transparent px-3 text-sm" />
              <input type="password" value={localCode} onChange={(e) => setLocalCode(e.target.value)} placeholder="Code Fondateur (ce navigateur)" autoComplete="off" className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 bg-transparent px-3 text-sm" />
              <input type="password" value={serverCode} onChange={(e) => setServerCode(e.target.value)} placeholder="Code serveur" autoComplete="off" className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 bg-transparent px-3 text-sm" />
              <button type="button" disabled={busy || !amount || !localCode || !serverCode} onClick={give} className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#171513] font-black text-sm cursor-pointer disabled:opacity-60">Valider</button>
              <button type="button" data-testid="founder-test-reset" disabled={busy || !localCode || !serverCode || !testBalance} onClick={resetTest} className="w-full min-h-[44px] rounded-xl border border-red-500/60 text-red-600 dark:text-red-400 font-black text-sm cursor-pointer disabled:opacity-40">Remettre le solde de test à zéro</button>
            </>
          )}
        </div>
      )}
      {msg && <p role="status" className="text-xs font-bold text-gray-800 dark:text-gray-100">{msg}</p>}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
