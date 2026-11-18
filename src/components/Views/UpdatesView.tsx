import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Rocket, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  ChevronRight, 
  ArrowLeft,
  Info,
  ShieldCheck
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { FounderAnnouncementService } from '../../services/FounderAnnouncementService';
import { FounderAnnouncement } from '../../types';

interface UpdatesViewProps {
  onBack: () => void;
  onOpenAnnouncement: (id: string) => void;
}

export const UpdatesView: React.FC<UpdatesViewProps> = ({
  onBack,
  onOpenAnnouncement
}) => {
  const [announcements, setAnnouncements] = useState<FounderAnnouncement[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    const unsubscribe = FounderAnnouncementService.subscribeAnnouncements((items) => {
      const filtered = items.filter(
        item => item.type === 'NOUVEAUTE' || item.type === 'MISE_A_JOUR_A_VENIR'
      );
      setAnnouncements(filtered);
      setIsLoading(false);
    }, false);

    return () => unsubscribe();
  }, []);

  return (
    <div className="w-full pb-24 space-y-5 animate-fadeIn text-[#171513] dark:text-white select-none max-w-3xl mx-auto">
      <PageHeader 
        icon={Sparkles}
        title="Nouveautés & Feuille de Route" 
        subtitle="Découverte des fonctionnalités publiées et des prochaines évolutions du réseau"
        onBack={onBack} 
      />

      {isLoading ? (
        <div className="p-8 text-center text-xs font-mono text-gray-400 space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--gold)] border-t-transparent animate-spin mx-auto" />
          <p>Chargement du journal des mises à jour...</p>
        </div>
      ) : announcements.length === 0 ? (
        <div className="p-8 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800 text-center space-y-3">
          <Rocket className="w-10 h-10 text-[var(--gold)] mx-auto" />
          <h3 className="text-sm font-bold font-mono uppercase text-[#171513] dark:text-white">
            Aucune mise à jour programmée
          </h3>
          <p className="text-xs text-[#57524D] dark:text-gray-400">
            Toutes les fonctionnalités de la version actuelle sont stables et opérationnelles.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((item) => {
            const isUpcoming = item.type === 'MISE_A_JOUR_A_VENIR';

            return (
              <div
                key={item.id}
                onClick={() => onOpenAnnouncement(item.id)}
                className="p-5 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800/80 hover:border-[var(--gold)]/60 transition-all cursor-pointer space-y-3 group active:scale-[0.99]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isUpcoming ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Bientôt • {item.plannedDate || 'À venir'}
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Nouveauté disponible
                      </span>
                    )}

                    {item.versionTag && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--gold)]/10 text-[#8A6A12] dark:text-[var(--gold)] border border-[var(--gold)]/20">
                        {item.versionTag}
                      </span>
                    )}
                  </div>

                  <span className="text-[10px] font-mono text-gray-400">
                    {new Date(item.startAt || item.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-[#171513] dark:text-white group-hover:text-[var(--gold)] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                    {item.summary}
                  </p>
                </div>

                {item.features && item.features.length > 0 && (
                  <div className="pt-2 border-t border-gray-200 dark:border-gray-800/80 flex items-center justify-between text-xs">
                    <span className="text-[10px] font-mono font-bold text-gray-400">
                      • {item.features.length} fonctionnalité(s) au programme
                    </span>

                    <span className="text-[10px] font-mono font-bold text-[var(--gold)] flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>Consulter la fiche</span>
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
