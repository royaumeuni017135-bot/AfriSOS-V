import React from 'react';
import { ShieldAlert, LifeBuoy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface Props { onContact: () => void }

/** Écran affiché tout de suite quand le Fondateur suspend (ou met en corbeille) le compte de la personne connectée. */
export const AccountNoticeOverlay: React.FC<Props> = ({ onContact }) => {
  const auth: any = useAuth();
  const notice = auth?.accountNotice as { kind: 'SUSPENDED' | 'TRASHED'; message: string } | null | undefined;
  if (!notice) return null;
  return (
    <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[900] bg-black/80 backdrop-blur-sm flex items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0C0F17] border-2 border-red-500/60 p-6 text-center space-y-4 shadow-2xl">
        <div className="mx-auto w-14 h-14 rounded-full bg-red-500/15 border border-red-500/50 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7 text-red-500" />
        </div>
        <h2 className="text-lg font-black text-[#171513] dark:text-white">{notice.kind === 'SUSPENDED' ? 'Compte suspendu' : 'Compte désactivé'}</h2>
        <p className="text-sm text-[#3B3731] dark:text-gray-300 leading-relaxed">{notice.message}</p>
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => { auth.dismissAccountNotice?.(); onContact(); }}
            className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition"
          >
            <LifeBuoy className="w-4 h-4" /> Contacter le service client
          </button>
          <button
            type="button"
            onClick={() => auth.dismissAccountNotice?.()}
            className="w-full min-h-[42px] rounded-xl bg-black/5 dark:bg-white/10 text-[#171513] dark:text-white font-bold text-xs cursor-pointer"
          >
            J'ai compris
          </button>
        </div>
      </div>
    </div>
  );
};
