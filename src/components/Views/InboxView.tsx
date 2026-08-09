import React, { useState } from 'react';
import { Inbox, Bell, Users, Award, ShieldAlert, Check } from 'lucide-react';
import { NotificationItem } from '../../types';
import { getStoredNotifications, saveNotifications } from '../../utils/storage';

interface InboxViewProps {
  onBack: () => void;
}

export const InboxView: React.FC<InboxViewProps> = ({ onBack }) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>(getStoredNotifications());
  const [activeFilter, setActiveFilter] = useState<'all' | 'alert' | 'community' | 'system'>('all');

  const filteredNotifs = notifications.filter(
    n => activeFilter === 'all' || n.type === activeFilter
  );

  const markAllRead = () => {
    const updated = notifications.map(n => ({ ...n, read: true }));
    setNotifications(updated);
    saveNotifications(updated);
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="text-xs text-[#D4AF37] font-bold">
            ← Retour
          </button>
          <h1 className="text-base font-extrabold text-white font-serif">Boîte de Réception</h1>
        </div>

        <button
          onClick={markAllRead}
          className="text-xs text-[#D4AF37] hover:underline font-semibold"
        >
          Tout marquer lu
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-1">
        {[
          { id: 'all', label: 'Toutes' },
          { id: 'alert', label: '⚠️ Alertes' },
          { id: 'community', label: '👥 Communauté' },
          { id: 'system', label: '🛡️ AfriSOS' }
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setActiveFilter(f.id as any)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              activeFilter === f.id
                ? 'bg-[#D4AF37] text-black shadow'
                : 'bg-[#141A26] text-gray-300 hover:bg-gray-800'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Notification Cards */}
      <div className="space-y-2">
        {filteredNotifs.length === 0 ? (
          <div className="p-8 text-center text-gray-400 text-xs bg-[#141A26] rounded-2xl">
            Aucun message dans cette catégorie.
          </div>
        ) : (
          filteredNotifs.map((notif) => (
            <div
              key={notif.id}
              className={`p-4 rounded-2xl border transition-all ${
                notif.read
                  ? 'bg-[#141A26]/80 border-gray-800'
                  : 'bg-[#192233] border-[#D4AF37]/50 shadow-md'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-gray-800 border border-gray-700 shrink-0 text-[#D4AF37]">
                  <Bell className="w-4 h-4" />
                </div>

                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-white">{notif.title}</h3>
                    <span className="text-[10px] text-gray-400">{notif.timeAgo}</span>
                  </div>
                  <p className="text-xs text-gray-300 mt-1">{notif.message}</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

    </div>
  );
};
