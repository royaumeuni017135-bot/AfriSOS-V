import React, { useState } from 'react';
import { 
  Megaphone, 
  ShieldAlert, 
  Settings, 
  ShieldCheck, 
  Bug, 
  Lightbulb, 
  MessageSquare, 
  Info 
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { usePullToRefresh, RefreshRoundButton } from '../../hooks/usePullToRefresh';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { CommunicationsService, SentinelInviteService } from '../../services/communityService';
import { useAuth } from '../../context/AuthContext';
import { readSentinelInviteStatus, writeSentinelInviteStatus } from '../../hooks/useSentinelAccess';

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
  kind?: string;
}

import { COMMUNICATIONS_SEEN_EVENT } from '../../utils/communicationsEvents';
export { COMMUNICATIONS_SEEN_EVENT };

export const CommunicationsView: React.FC<CommunicationsViewProps> = ({ 
  onBack, 
  onOpenSupportChat,
  onOpenBugReport,
  onOpenSuggestion
}) => {
  // Annonces réelles diffusées par le Fondateur (et par les campagnes). Les non-lues sont mises en évidence, puis marquées comme vues.
  const [communications, setCommunications] = useState<CommunicationItem[]>([]);
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);
  const [inviteAnswer, setInviteAnswer] = useState<string>('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const { firebaseUser } = useAuth();
  React.useEffect(() => {
    const st = readSentinelInviteStatus(firebaseUser?.uid);
    if (st === 'accepted' || st === 'declined') setInviteAnswer(st);
  }, [firebaseUser?.uid]);
  const answerInvite = async (answer: 'accept' | 'decline') => {
    if (inviteBusy) return;
    setInviteBusy(true);
    try {
      const r = await SentinelInviteService.respond(answer);
      const st = r.status === 'accepted' ? 'accepted' : 'declined';
      if (firebaseUser?.uid) writeSentinelInviteStatus(firebaseUser.uid, st);
      setInviteAnswer(st);
    } catch { /* on peut réessayer */ }
    setInviteBusy(false);
  };

  React.useEffect(() => {
    let cancelled = false;
    CommunicationsService.list()
      .then((r) => {
        if (cancelled) return;
        setCommunications(r.items.map((i) => ({
          id: i.id,
          category: i.category,
          title: i.title,
          message: i.message,
          kind: (i as any).kind,
          timestamp: i.publishAt,
          read: String(i.publishAt) <= String(r.lastSeenAt)
        })));
        if (r.unread > 0) {
          CommunicationsService.markSeen()
            .then(() => { try { window.dispatchEvent(new Event(COMMUNICATIONS_SEEN_EVENT)); } catch {} })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const [liveReloadKey, setLiveReloadKey] = React.useState(0);
  React.useEffect(() => {
    const unsub = subscribeToContactSettings((data) => {
      setContactSettings(data);
    });
    return () => unsub();
  }, [liveReloadKey]);

  const { ref: pullRef, indicator: pullIndicator, refreshing: pullBusy, refreshNow } = usePullToRefresh(() => { setLiveReloadKey(k => k + 1); });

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
    <div ref={pullRef} className="h-full w-full flex flex-col overflow-hidden bg-[#050505] light:bg-[#FBF9F4] text-white light:text-[#171513] font-sans">
      {pullIndicator}
      {/* Header Partagé */}
      <PageHeader
        title="Communication & Alertes"
        subtitle="Les informations officielles & annonces importantes"
        icon={Megaphone}
        onBack={onBack}
        rightAction={<RefreshRoundButton onClick={() => void refreshNow()} spinning={pullBusy} />}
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
                <h2 className="text-[11px] font-black uppercase tracking-widest text-gray-400 light:text-[#6B6661]">
                  {cat.label}
                </h2>
              </div>
              <div className="space-y-2.5">
                {items.map(item => (
                  <div 
                    key={item.id} 
                    className={`p-4 rounded-2xl border transition-all ${
                      item.read 
                        ? 'bg-[#111114] light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5]' 
                        : 'bg-[#111114] light:bg-[#FFFFFF] border-[#D4AF37]/50 shadow-sm ring-1 ring-[#D4AF37]/20'
                    }`}
                  >
                    <h3 className="text-xs font-black leading-tight mb-1 text-white light:text-[#171513]">{!item.read && <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] mr-1.5 align-middle" />}{item.title}</h3>
                    <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-relaxed">
                      {item.message}
                    </p>
                    {item.kind === 'sentinel_invite' && (
                      <div className="mt-3 space-y-2" data-testid="sentinel-invite-actions">
                        {inviteAnswer === 'accepted' ? (
                          <p className="text-xs font-bold text-emerald-500">Merci ! La page Sentinelles est maintenant disponible pour toi.</p>
                        ) : inviteAnswer === 'declined' ? (
                          <p className="text-xs text-gray-400 light:text-[#57524D]">C'est noté, aucune obligation. Merci pour ton engagement.</p>
                        ) : (
                          <div className="flex gap-2">
                            <button type="button" disabled={inviteBusy} onClick={() => answerInvite('accept')} className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-xs font-black disabled:opacity-60">Je suis intéressé(e)</button>
                            <button type="button" disabled={inviteBusy} onClick={() => answerInvite('decline')} className="flex-1 min-h-[44px] rounded-xl border border-gray-600 light:border-[#C9C2B5] text-xs font-bold text-gray-300 light:text-[#171513] disabled:opacity-60">Pas maintenant</button>
                          </div>
                        )}
                      </div>
                    )}
                    <p className="text-[9px] text-gray-500 mt-1.5">{new Date(item.timestamp).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* État Vide Élégant */}
        {communications.length === 0 && (
          <div className="py-12 flex flex-col items-center text-center space-y-4">
            <div className="w-20 h-20 rounded-full bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center shadow-inner">
              <Megaphone className="w-8 h-8 text-[#D4AF37] opacity-60" />
            </div>
            <div className="space-y-1 px-8">
              <h3 className="text-sm font-black font-serif text-white light:text-[#171513]">Rien de nouveau pour le moment</h3>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661] leading-relaxed">
                Les communications importantes d'AfriSOS apparaîtront ici dès qu'elles seront diffusées.
              </p>
            </div>
          </div>
        )}

        {/* Quick Actions Section */}
        <section className="space-y-3 pt-2">
          <div className="flex items-center gap-2 px-1">
            <Info className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="text-[11px] font-black uppercase tracking-widest text-gray-400 light:text-[#6B6661]">
              Actions & Retours
            </h2>
          </div>
          
          <div className="grid grid-cols-2 gap-2.5">
            {/* Bug Report */}
            <button
              onClick={handleBugReport}
              className="p-4 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] flex flex-col items-center justify-center gap-2 group active:scale-[0.98] transition-all shadow-sm cursor-pointer hover:border-red-500/50"
            >
              <div className="p-2.5 rounded-xl bg-red-500/10 text-red-500 group-hover:bg-red-500 group-hover:text-white transition-colors">
                <Bug className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-tight text-white light:text-[#171513]">Signaler un bug</span>
            </button>

            {/* Suggestion */}
            <button
              onClick={handleSuggestion}
              className="p-4 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] flex flex-col items-center justify-center gap-2 group active:scale-[0.98] transition-all shadow-sm cursor-pointer hover:border-amber-500/50"
            >
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors">
                <Lightbulb className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-tight text-white light:text-[#171513]">Suggestion</span>
            </button>
          </div>
        </section>
      </div>

      {/* Support Reminder */}
      <footer className="p-4 bg-[#0E0E0E] light:bg-[#FFFFFF] border-t border-gray-800 light:border-[#E5E0D5] safe-pb">
        <div className="p-3.5 rounded-2xl bg-[#121620] light:bg-[#FAF7F0] border border-[#D4AF37]/30 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[#D4AF37] text-black">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold text-white light:text-[#171513] leading-tight">Besoin d'une aide personnalisée ?</p>
            <p className="text-[9px] text-gray-400 light:text-[#6B6661] truncate">
              {contactSettings?.availabilityMode === 'ONLINE' && "Conseillers d'assistance actuellement en ligne."}
              {contactSettings?.availabilityMode === 'REPLY_WITHIN_24H' && "Assistance disponible : réponse sous 24 h."}
              {contactSettings?.availabilityMode === 'OFFLINE' && "Assistance hors ligne : laissez un message dans le support."}
              {!contactSettings?.availabilityMode && (contactSettings?.supportHours || "Échangez directement avec un conseiller officiel.")}
            </p>
          </div>
          <button 
            onClick={() => onOpenSupportChat?.()}
            className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#b5952f] text-black text-[9px] font-black uppercase tracking-tight shrink-0 cursor-pointer active:scale-95 transition-all"
          >
            Support
          </button>
        </div>
      </footer>
    </div>
  );
};
