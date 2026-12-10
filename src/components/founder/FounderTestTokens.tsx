import React, { useState } from 'react';
import { FlaskConical } from 'lucide-react';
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
  const [codeSet, setCodeSet] = useState(false);
  const [amount, setAmount] = useState('10000');
  const [localCode, setLocalCode] = useState('');
  const [serverCode, setServerCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const openPanel = async () => {
    setOpen(true); setMsg('');
    try { const s = await FounderTestTokensService.status(); setAvailable(true); setCodeSet(s.codeSet); }
    catch { setAvailable(false); }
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
      setMsg(`✅ ${Number(r.amount).toLocaleString('fr-FR')} jetons ajoutés. Nouveau solde : ${Number(r.newBalance).toLocaleString('fr-FR')}.`);
      setLocalCode(''); setServerCode('');
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  return (
    <section className="rounded-2xl border border-dashed border-[#D4AF37]/60 p-3 space-y-2" data-testid="founder-test-tokens">
      <button type="button" onClick={openPanel} className="w-full min-h-[44px] flex items-center justify-center gap-2 text-sm font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer">
        <FlaskConical className="w-4 h-4" aria-hidden="true" /> Me donner des jetons (test Fondateur)
      </button>
      {open && available === false && <p className="text-xs text-gray-600 dark:text-gray-300">Non disponible ici : réservé au Fondateur Suprême, et désactivé sur ce site.</p>}
      {open && available && (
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
            </>
          )}
        </div>
      )}
      {msg && <p role="status" className="text-xs font-bold text-gray-800 dark:text-gray-100">{msg}</p>}
    </section>
  );
};
