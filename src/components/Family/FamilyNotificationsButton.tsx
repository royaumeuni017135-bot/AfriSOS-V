import React, { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { NotificationItem } from '../../types';
import { NotificationRepository } from '../../repositories/NotificationRepository';
import { NotificationService } from '../../services/NotificationService';
import { isFamilyNotification } from '../../utils/notificationCategories';

/** Petite cloche de l'en-tête Famille : les notifications du Cercle familial, et elles seulement. */
export const FamilyNotificationsButton: React.FC = () => {
  const [items, setItems] = useState<NotificationItem[]>(() => NotificationRepository.getAll().filter(isFamilyNotification));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setItems(NotificationRepository.getAll().filter(isFamilyNotification));
    return NotificationService.subscribe((all) => setItems(all.filter(isFamilyNotification)));
  }, []);

  const unread = items.filter((n) => !n.read).length;

  const markRead = () => {
    const all = NotificationRepository.getAll();
    NotificationRepository.saveAll(all.map((n) => (isFamilyNotification(n) ? { ...n, read: true } : n)));
    NotificationService.emitChange();
  };

  return (
    <>
      <button
        type="button"
        data-testid="family-bell"
        onClick={() => setOpen(true)}
        title="Notifications famille"
        aria-label={`Notifications famille${unread ? `, ${unread} non lues` : ''}`}
        className="relative before:absolute before:-inset-[7px] before:content-[''] w-[30px] h-[30px] rounded-[10px] bg-[var(--gold)]/15 text-[var(--gold)] border border-[var(--gold)]/30 flex items-center justify-center cursor-pointer"
      >
        <Bell className="w-[14px] h-[14px]" />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-xs leading-4 font-bold text-center">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-lg flex items-center justify-center p-4" onClick={() => setOpen(false)} data-testid="family-notifs-panel">
          <div role="dialog" aria-label="Notifications famille" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm max-h-[80vh] flex flex-col rounded-3xl bg-white dark:bg-[#141414] border-2 border-[#D4AF37] shadow-2xl">
            <div className="flex items-center justify-between gap-2 p-4 border-b border-gray-200 dark:border-gray-800">
              <h3 className="text-base font-black font-serif text-[#171513] dark:text-white">👨‍👩‍👧 Notifications famille</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#171513] dark:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2">
              {items.length === 0 ? (
                <p className="text-xs text-[#57524D] dark:text-gray-400 text-center py-6">Aucune notification famille pour le moment.</p>
              ) : items.map((n) => (
                <div key={n.id} className={`p-3 rounded-2xl border text-left ${n.read ? 'border-gray-200 dark:border-gray-800' : 'border-[#D4AF37]/60 bg-[#D4AF37]/10'}`}>
                  <p className="text-xs font-bold text-[#171513] dark:text-white">{n.title}</p>
                  <p className="text-xs text-[#57524D] dark:text-gray-300 mt-0.5">{n.message}</p>
                  {n.timeAgo && <p className="text-xs text-[#8C6D14] dark:text-[#D4AF37] mt-1">{n.timeAgo}</p>}
                </div>
              ))}
            </div>
            {unread > 0 && (
              <div className="p-3 border-t border-gray-200 dark:border-gray-800">
                <button type="button" onClick={markRead} className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-bold text-xs cursor-pointer">Tout marquer comme lu</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
