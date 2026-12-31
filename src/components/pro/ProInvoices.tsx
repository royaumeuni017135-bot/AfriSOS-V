import React, { useEffect, useState } from 'react';
import { auth } from '../../config/firebase';
import { isSubscriptionReceiptLabel } from '../../utils/proBilling';
import { useProLanguage } from '../../context/ProLanguageContext';

interface Receipt { number: string; label: string; at: string; netXof: number; feesXof: number; totalXof: number; test: boolean }

const xof = (n: number) => `${n.toLocaleString('fr-FR')} F`;

/** Factures de l'Espace Pro = reçus des abonnements payés (propriétaire). */
export const ProInvoices: React.FC = () => {
  const { t, lang } = useProLanguage();
  const [items, setItems] = useState<Receipt[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await auth?.currentUser?.getIdToken();
        if (!token) throw new Error('auth');
        const res = await fetch('/api/subscriptions/receipts', { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !Array.isArray(data?.receipts)) throw new Error('load');
        if (!cancelled) setItems((data.receipts as Receipt[]).filter((r) => isSubscriptionReceiptLabel(r.label)));
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 space-y-3" data-testid="pro-invoices">
      <h4 className="text-sm font-bold text-[#171513] dark:text-white">{t('Mes factures', 'My invoices')}</h4>
      {error && <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{t('Impossible de charger tes factures pour le moment.', 'Unable to load your invoices right now.')}</p>}
      {!error && items === null && <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{t('Chargement…', 'Loading…')}</p>}
      {!error && items && items.length === 0 && (
        <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]" data-testid="pro-invoices-empty">{t("Aucune facture pour l'instant.", 'No invoices yet.')}</p>
      )}
      {items && items.map((r) => (
        <div key={r.number} className="p-3 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 space-y-0.5" data-testid="pro-invoice-row">
          <div className="flex justify-between gap-2">
            <span className="text-xs font-bold text-[#171513] dark:text-white">{r.label}</span>
            <span className="text-xs font-mono font-black text-[#8A6A12] dark:text-[#D4AF37]">{xof(r.totalXof)}</span>
          </div>
          <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
            {r.number} • {r.at ? new Date(r.at).toLocaleDateString(lang === 'en' ? 'en-GB' : 'fr-FR') : ''}
          </p>
          <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
            {t(`Abonnement ${xof(r.netXof)} + frais de paiement ${xof(r.feesXof)}`, `Subscription ${xof(r.netXof)} + payment fees ${xof(r.feesXof)}`)}
          </p>
        </div>
      ))}
    </section>
  );
};
