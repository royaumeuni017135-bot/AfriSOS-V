import React from 'react';
import ChoiceCountdown from './ChoiceCountdown';
import ServiceChat from './ServiceChat';
import { choiceSecondsLeft } from '../../shared/partnerChoice';

type Call = (path: string, init?: { method?: string; body?: any }) => Promise<any>;
export type TrackTab = 'suivi' | 'chat';

/** Haut de la page de suivi quand le client a choisi son prestataire : état du délai, numéros, et onglet Messagerie. */
export default function ChoiceTrackingPanel({ request, tab, setTab, call }: { request: any; tab: TrackTab; setTab: (t: TrackTab) => void; call: Call }) {
  const chosen = Boolean(request?.chosenPartnerId);
  const accepted = ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED'].includes(String(request?.status));
  if (!chosen && !accepted) return null;

  const total = Math.max(1, Math.round((Date.parse(request.choiceExpiresAt || '') - Date.parse(request.createdAt || '')) / 1000) || 600);
  const waiting = chosen && !accepted && request.choiceStatus === 'PENDING' && choiceSecondsLeft(request.choiceExpiresAt) > 0;
  const open = chosen && !accepted && !waiting;
  const phone = String(request.partnerPhone || '').trim();
  const digits = phone.replace(/\D/g, '');

  return (
    <div data-testid="choice-panel" className="space-y-3 mb-4">
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-white/5 border border-white/10">
        {(['suivi', 'chat'] as TrackTab[]).map(t => (
          <button key={t} type="button" data-testid={`track-tab-${t}`} onClick={() => setTab(t)}
            className={`py-2 rounded-xl text-xs font-extrabold ${tab === t ? 'bg-[#D4AF37] text-black' : 'opacity-80'}`}>
            {t === 'suivi' ? 'Suivi' : '💬 Messagerie'}
          </button>
        ))}
      </div>

      {tab === 'chat' && <ServiceChat requestId={request.requestId || request.id} call={call} me="CLIENT" />}

      {tab === 'suivi' && (chosen || accepted) && (
        <div className="p-4 rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 space-y-3">
          <p className="text-xs font-extrabold">
            {accepted ? `✅ ${request.chosenPartnerName || request.partnerName || 'Un prestataire'} a accepté votre demande` : `⭐ Vous avez choisi ${request.chosenPartnerName || 'un prestataire'}`}
          </p>
          {waiting && (
            <>
              <ChoiceCountdown expiresAt={request.choiceExpiresAt} totalSec={total} />
              <p className="text-[11px] opacity-90 leading-snug">
                Vous pouvez l'appeler pour vous coordonner. Il doit accepter dans l'application : c'est ce qui active le suivi et la protection AfriSOS.
              </p>
            </>
          )}
          {open && <p className="text-[11px] opacity-90">Le prestataire n'a pas pris la demande à temps : elle est envoyée à tous les prestataires proches, le premier qui accepte la prend.</p>}
          {(waiting || accepted) && digits.length >= 8 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs">📞 {phone}</span>
              <a href={`tel:${phone.replace(/\s+/g, '')}`} data-testid="choice-call" className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-extrabold">Appeler</a>
              <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" data-testid="choice-whatsapp" className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">WhatsApp</a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
