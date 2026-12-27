import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { MessageSquare, X } from 'lucide-react';
import { db, isFirestore } from '../../config/firebase';

interface Alert { id: string; who: string; preview: string }

/**
 * Bandeau d'alerte du Fondateur : s'affiche en haut de l'écran, comme un SMS,
 * dès qu'un citoyen écrit au Support pendant que l'application est ouverte.
 */
export const FounderSupportAlert: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const seen = useRef<Map<string, number>>(new Map());
  const primed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [alert, setAlert] = useState<Alert | null>(null);

  useEffect(() => {
    if (!isFirestore(db)) return;
    const unsub = onSnapshot(
      // Seulement les conversations en attente (et non toute la collection) : léger et peu coûteux.
      query(collection(db, 'supportConversations'), where('status', '==', 'AWAITING_FOUNDER')),
      (snap) => {
        let fresh: Alert | null = null;
        snap.docs.forEach((d) => {
          const x: any = d.data();
          const unread = Number(x.unreadByFounder || 0);
          const before = seen.current.get(d.id) || 0;
          seen.current.set(d.id, unread);
          if (primed.current && x.status === 'AWAITING_FOUNDER' && unread > before) {
            fresh = { id: d.id, who: String(x.userDisplayName || 'Citoyen').slice(0, 40), preview: String(x.lastMessagePreview || '').slice(0, 100) };
          }
        });
        primed.current = true;
        if (fresh) {
          setAlert(fresh);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setAlert(null), 9000);
        }
      },
      () => {}
    );
    return () => { unsub(); if (timer.current) clearTimeout(timer.current); };
  }, []);

  if (!alert) return null;
  return (
    <div className="fixed left-0 right-0 top-0 z-[400] px-3 pt-[max(env(safe-area-inset-top),8px)] pointer-events-none" data-testid="founder-support-alert">
      <div className="max-w-md mx-auto pointer-events-auto flex items-stretch rounded-2xl shadow-xl border border-[#D4AF37]/50 bg-white dark:bg-[#141417] text-[#171513] dark:text-white overflow-hidden">
        <button
          type="button"
          onClick={() => { setAlert(null); onOpen(); }}
          className="flex-1 min-h-[56px] flex items-center gap-3 p-3 text-left"
        >
          <span className="w-9 h-9 rounded-full bg-[#D4AF37] text-black flex items-center justify-center shrink-0"><MessageSquare className="w-4 h-4" /></span>
          <span className="min-w-0">
            <span className="block text-xs font-black truncate">💬 Support : {alert.who}</span>
            <span className="block text-xs text-[#6B6661] dark:text-gray-300 truncate">{alert.preview}</span>
          </span>
        </button>
        <button type="button" aria-label="Fermer" onClick={() => setAlert(null)} className="w-11 min-h-[44px] flex items-center justify-center text-[#6B6661] dark:text-gray-300">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
