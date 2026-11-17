import React, { useEffect, useRef, useState } from 'react';

export interface ChatMessage { id: string; from: 'CLIENT' | 'PARTNER'; text: string; createdAt: string }
type Call = (path: string, init?: { method?: string; body?: any }) => Promise<any>;

/** Messagerie client ↔ prestataire (texte). Même composant des deux côtés ; `call` fournit l'accès sécurisé au serveur. */
export default function ServiceChat({ requestId, call, me }: { requestId: string; call: Call; me: 'CLIENT' | 'PARTNER' }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const load = async () => {
    try {
      const d = await call(`/api/services/request/${requestId}/messages`);
      if (d?.success) setMessages(d.messages || []);
      else if (d?.error) setError(d.error);
    } catch { /* on réessaie au prochain passage */ }
  };

  useEffect(() => {
    void load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [requestId]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    setError(null);
    try {
      const d = await call(`/api/services/request/${requestId}/messages`, { method: 'POST', body: { text: t } });
      if (d?.success) { setText(''); await load(); } else setError(d?.error || 'Envoi impossible.');
    } catch { setError('Envoi impossible.'); }
    setSending(false);
  };

  return (
    <div data-testid="service-chat" className="flex flex-col gap-2">
      <div className="max-h-64 min-h-[8rem] overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-2 space-y-1.5">
        {messages.length === 0 && <p className="text-[11px] opacity-70 text-center py-6">Aucun message. Écrivez le premier pour vous coordonner.</p>}
        {messages.map(m => (
          <div key={m.id} className={`flex ${m.from === me ? 'justify-end' : 'justify-start'}`}>
            <p className={`max-w-[80%] px-3 py-1.5 rounded-2xl text-xs break-words ${m.from === me ? 'bg-[#D4AF37] text-black' : 'bg-white/10'}`}>{m.text}</p>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {error && <p className="text-[11px] text-red-400">{error}</p>}
      <div className="flex gap-2">
        <input
          data-testid="chat-input"
          value={text}
          maxLength={500}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') void send(); }}
          placeholder="Votre message…"
          className="flex-1 min-w-0 rounded-xl border border-white/15 bg-transparent px-3 py-2 text-xs"
        />
        <button type="button" onClick={send} disabled={sending || !text.trim()} className="px-4 rounded-xl bg-[#D4AF37] text-black text-xs font-extrabold disabled:opacity-40">Envoyer</button>
      </div>
    </div>
  );
}
