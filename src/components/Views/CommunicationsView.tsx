import React, { useState } from 'react';
import { 
  Megaphone, 
  ShieldAlert, 
  Newspaper, 
  Settings, 
  ShieldCheck, 
  Bug, 
  Lightbulb, 
  MessageSquare, 
  ChevronRight, 
  Info 
} from 'lucide-react';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { motion, AnimatePresence } from 'motion/react';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';

interface CommunicationsViewProps {
  onBack: () => void;
  onOpenSupportChat?: (prefix?: string) => void;
  onOpenBugReport?: () => void;
  onOpenSuggestion?: () => void;
}

interface CommunicationItem {
  id: string;
  category: 'alert' | 'news' | 'service' | 'safety';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export const CommunicationsView: React.FC<CommunicationsViewProps> = ({ 
  onBack, 
  onOpenSupportChat,
  onOpenBugReport,
  onOpenSuggestion
}) => {
  // Sources réelles - Pour le moment vide conformément aux instructions (pas de fake data)
  const [communications] = useState<CommunicationItem[]>([]);
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);

  React.useEffect(() => {
    const unsub = subscribeToContactSettings((data) => {
      setContactSettings(data);
    });
    return () => unsub();
  }, []);

  const categories = [
    { id: 'alert', label: 'Alertes importantes', icon: <ShieldAlert className="w-4 h-4" />, color: 'text-red-500' },
    { id: 'news', label: 'Actualités AfriSOS', icon: <Megaphone className="w-4 h-4" />, color: 'text-[#D4AF37]' },
    { id: 'service', label: 'Service', icon: <Settings className="w-4 h-4" />, color: 'text-blue-500' },
    { id: 'safety', label: 'Conseils sécurité', icon: <ShieldCheck className="w-4 h-4" />, color: 'text-emerald-500' },
  ];

  const handleBugReport = () => {
    if (onOpenBugReport) {
      onOpenBugReport();
    } else if (onOpenSupportChat) {
      onOpenSupportChat('[BUG] ');
    }
  };

  const handleSuggestion = () => {
    if (onOpenSuggestion) {
      onOpenSuggestion();
    } else if (onOpenSupportChat) {
      onOpenSupportChat('[SUGGESTION] ');
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#FBF9F4] dark:bg-[#050505] text-[#171513] dark:text-[#F5F1E6] font-sans transition-colors duration-300">
      {/* Header Partagé */}
      <PageHeader
        title="Communication & Alertes"
        subtitle="Les informations officielles & annonces importantes"
        icon={Megaphone}
        onBack={onBack}
        className="mx-0 mt-0 rounded-none mb-0 shrink-0 sticky top-0 z-10"
      />

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-6">
        
        {/* Render categories only if they have data */}
        {categories.map(cat => {
          const items = communications.filter(c => c.category === cat.id);
          if (items.length === 0) return null;

          return (
            <section key={cat.id} className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <div className={`${cat.color}`}>{cat.icon}</div>
                <h2 className="text-[11px] font-black uppercase tracking-widest text-[#6B6661] dark:text-gray-400">
                  {cat.label}
                </h2>
              </div>
              <div className="space-y-2.5">
                {items.map(item => (
                  <div 
                    key={item.id} 
                    className={`p-4 rounded-2xl border transition-all ${
                      item.read 
                        ? 'bg-[#FFFFFF] dark:bg-[#10141D]/50 border-[#E5E0D5] dark:border-gray-900' 
                        : 'bg-[#FFFFFF] dark:bg-[#10141D] border-[#D4AF37]/35 shadow-sm ring-1 ring-[#D4AF37]/10'
                    }`}
                  >
                    <h3 className="text-xs font-black leading-tight mb-1">{item.title}</h3>
                    <p className="text-[11px] text-[#57524D] dark:text-gray-400 leading-relaxed">
                      {item.message}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* État Vide Élégant */}
        {communications.length === 0 && (
          <div className="py-12 flex flex-col items-center text-center space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="w-20 h-20 rounded-full bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-center shadow-inner">
              <Megaphone className="w-8 h-8 text-[#D4AF37] opacity-40" />
            </div>
            <div className="space-y-1 px-8">
              <h3 className="text-sm font-black font-serif">Rien de nouveau pour le moment</h3>
              <p className="text-[11px] text-[#6B6661] dark:text-gray-400 leading-relaxed">
                Les communications importantes d'AfriSOS apparaîtront ici dès qu'elles seront diffusées.
              </p>
            </div>
          </div>
        )}

        {/* Quick Actions Section */}
        <section className="space-y-3 pt-2">
          <div className="flex items-center gap-2 px-1">
            <Info className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="text-[11px] font-black uppercase tracking-widest text-[#6B6661] dark:text-gray-400">
              Actions & Retours
            </h2>
          </div>
          
          <div className="grid grid-cols-2 gap-2.5">
            {/* Bug Report */}
            <button
              onClick={handleBugReport}
              className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 flex flex-col items-center justify-center gap-2 group active:scale-[0.98] transition-all shadow-sm cursor-pointer hover:border-red-500/30"
            >
              <div className="p-2.5 rounded-xl bg-red-500/10 text-red-500 group-hover:bg-red-500 group-hover:text-white transition-colors">
                <Bug className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-tight">Signaler un bug</span>
            </button>

            {/* Suggestion */}
            <button
              onClick={handleSuggestion}
              className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 flex flex-col items-center justify-center gap-2 group active:scale-[0.98] transition-all shadow-sm cursor-pointer hover:border-amber-500/30"
            >
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 group-hover:bg-amber-500 group-hover:text-white transition-colors">
                <Lightbulb className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-tight">Suggestion</span>
            </button>
          </div>
        </section>
      </div>

      {/* Support Reminder */}
      <footer className="p-4 bg-[#FFFFFF] dark:bg-[#0E0E0E] border-t border-[#E5E0D5] dark:border-gray-800 safe-pb">
        <div className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#1A2234] border border-[#D4AF37]/20 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[#D4AF37] text-black">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <p className="text-[10px] font-bold dark:text-white leading-tight">Besoin d'une aide personnalisée ?</p>
            <p className="text-[9px] text-[#6B6661] dark:text-gray-400">
              {contactSettings?.availabilityMode === 'ONLINE' && "Conseillers d'assistance actuellement en ligne."}
              {contactSettings?.availabilityMode === 'REPLY_WITHIN_24H' && "Assistance disponible : réponse sous 24 h."}
              {contactSettings?.availabilityMode === 'OFFLINE' && "Assistance hors ligne : laissez un message dans le support."}
              {!contactSettings?.availabilityMode && (contactSettings?.supportHours || "Échangez directement avec un conseiller officiel.")}
            </p>
          </div>
          <button 
            onClick={() => onOpenSupportChat?.()}
            className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black text-[9px] font-black uppercase tracking-tight"
          >
            Support
          </button>
        </div>
      </footer>
    </div>
  );
};
