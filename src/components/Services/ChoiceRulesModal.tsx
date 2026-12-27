import React, { useState } from 'react';
import { CHOICE_RULES, CHOICE_RULES_TITLE, ChoicePrice } from '../../shared/partnerChoice';

interface Props {
  partnerName: string;
  price: ChoicePrice;
  balance: number | null;
  urgent: boolean;
  windowMin: number;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/** Règles à lire et à cocher avant de payer pour choisir son prestataire. */
export default function ChoiceRulesModal({ partnerName, price, balance, urgent, windowMin, busy, error, onConfirm, onClose }: Props) {
  const [ok, setOk] = useState(false);
  const enough = balance === null || balance >= price.tokens;
  return (
    <div data-testid="choice-rules-modal" className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-lg flex items-end sm:items-center justify-center p-3" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl border border-[#D4AF37]/30 bg-[#14110C] light:bg-[#FBF8F1] text-[#F5F1E6] light:text-[#2D2821] p-5 space-y-3 shadow-2xl">
        <h3 className="font-extrabold text-base">{CHOICE_RULES_TITLE}</h3>
        <p className="text-xs">
          Vous choisissez <strong className="text-[#D4AF37]">{partnerName}</strong>.
          {urgent ? ' Demande urgente : ' : ' '}il aura <strong>{windowMin} min</strong> pour répondre.
        </p>
        <ol className="list-decimal pl-5 space-y-1.5 text-[11px] leading-snug">
          {CHOICE_RULES.map((r, i) => <li key={i}>{r}</li>)}
        </ol>
        <p className="text-sm font-extrabold">
          Prix : {price.crossedTokens > 0 && <s className="opacity-60 font-normal mr-1">{price.crossedTokens}</s>}{price.tokens} jetons
          {balance !== null && <span className="text-[11px] font-normal opacity-80"> · votre solde : {balance}</span>}
        </p>
        <label className="flex items-start gap-2 text-xs cursor-pointer">
          <input data-testid="choice-rules-check" type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} className="mt-0.5" />
          <span>J'ai lu les règles. Je comprends que les jetons ne sont pas remboursés.</span>
        </label>
        {!enough && <p className="text-[11px] text-red-400">Solde insuffisant : achetez des jetons dans la Boutique.</p>}
        {error && <p data-testid="choice-error" className="text-[11px] text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-white/15 text-xs font-bold">Annuler</button>
          <button
            type="button"
            data-testid="choice-confirm"
            disabled={!ok || !enough || busy}
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black text-xs font-extrabold disabled:opacity-40"
          >
            {busy ? 'Un instant…' : `Payer ${price.tokens} jetons`}
          </button>
        </div>
      </div>
    </div>
  );
}
