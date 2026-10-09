import React, { useState, useEffect } from 'react';
import { ShieldAlert, AlertTriangle, UserX, CheckCircle, Trash2, Eye, Flag, ShieldCheck, Search, RefreshCw, EyeOff, MapPin, Calendar, Clock } from 'lucide-react';
import { Incident, CitizenPublication } from '../../types';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { getPublicAuthorName } from '../../utils/publicIdentity';
import { ScamValidationQueue } from './ScamValidationQueue';

interface ModerationCenterProps {
  incidents: Incident[];
  onCertifyIncident: (id: string) => void;
  onArchiveIncident: (id: string) => void;
  triggerQuickAction: (msg: string) => void;
}

export const ModerationCenter: React.FC<ModerationCenterProps> = ({
  incidents,
  onCertifyIncident,
  onArchiveIncident,
  triggerQuickAction
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'suspects' | 'reported' | 'hidden' | 'sentinels' | 'scams'>('suspects');
  const [hiddenPubs, setHiddenPubs] = useState<CitizenPublication[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Charger et écouter les publications masquées
  const loadHiddenPublications = () => {
    const all = PublicationRepository.getAll();
    const hidden = all.filter(p => p.status === 'HIDDEN');
    setHiddenPubs(hidden);
  };

  useEffect(() => {
    loadHiddenPublications();
    const unsubscribe = PublicationRepository.subscribe(() => {
      loadHiddenPublications();
    });
    return () => unsubscribe();
  }, []);

  // Action Démasquer
  const handleUnhide = (pubId: string) => {
    const res = PublicationService.unhidePublication(pubId);
    if (res.success) {
      triggerQuickAction(`Publication #${pubId} démasquée et rétablie dans le fil citoyen public.`);
      loadHiddenPublications();
    } else {
      triggerQuickAction(`Erreur lors du démasquage : ${res.error || 'Inconnu'}`);
    }
  };

  // Action Supprimer Définitivement
  const handleDeletePermanent = (pubId: string) => {
    if (window.confirm('Voulez-vous supprimer définitivement cette publication ?')) {
      PublicationRepository.delete(pubId);
      triggerQuickAction(`Publication #${pubId} définitivement supprimée.`);
      loadHiddenPublications();
    }
  };

  // Filter suspect incidents
  const suspectIncidents = incidents.filter(i => i.contestationsCount > 0 || (i.confirmationsCount === 0 && i.severity === 'critique'));

  // Publications masquées filtrées par recherche
  const filteredHiddenPubs = hiddenPubs.filter(p => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const title = (p.title || '').toLowerCase();
    const caption = (p.caption || '').toLowerCase();
    const author = (p.authorName || p.authorPseudo || '').toLowerCase();
    const city = (p.location?.city || p.location?.district || '').toLowerCase();
    return title.includes(q) || caption.includes(q) || author.includes(q) || city.includes(q);
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DE MODÉRATION */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 2 · SÉCURITÉ & MODÉRATION
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  RÉSEAU SAIN
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Centre de Modération & Salubrité
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Traitement des incidents contestés, gestion des publications masquées et maintien de l'intégrité de l'information.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#FAF7F0] dark:bg-black/60 p-1.5 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 shrink-0">
            {[
              { id: 'suspects', label: `Suspects (${suspectIncidents.length})` },
              { id: 'reported', label: 'Contenus Signalés' },
              { id: 'hidden', label: `Publications Masquées (${hiddenPubs.length})` },
              { id: 'sentinels', label: 'Sentinelles à Risque' },
              { id: 'scams', label: 'File Arnaques (Scam)' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[40px] whitespace-nowrap cursor-pointer ${
                  activeSubTab === tab.id
                    ? 'bg-[#D4AF37] text-black shadow-md font-black'
                    : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* 2. CONTENU DU BLOC ACTIF */}
      {activeSubTab === 'suspects' && (
        <div className="space-y-4">
          {suspectIncidents.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
              <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
              <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Aucun signalement suspect en cours</h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
                Tous les signalements actifs enregistrés dans le flux officiel ont un indice de confiance élevé et des confirmations suffisantes.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {suspectIncidents.map(inc => (
                <div 
                  key={inc.id} 
                  className="p-5 rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-white to-[#F8F4EC] dark:from-[#0E1322] dark:via-[#090D18] dark:to-[#070A10] border-2 border-amber-500/40 shadow-sm dark:shadow-md space-y-3.5"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-2.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-mono font-black uppercase border border-amber-500/30">
                      ⚠️ Contestation ({inc.contestationsCount})
                    </span>
                    <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 font-bold">📍 {inc.location?.city || 'Zone non spécifiée'}</span>
                  </div>

                  <div>
                    <h4 className="text-sm font-black text-[#171513] dark:text-white">{inc.title}</h4>
                    <p className="text-xs text-[#57524D] dark:text-gray-300 line-clamp-2 mt-1 leading-relaxed">{inc.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E5E0D5] dark:border-gray-800/80 text-xs font-mono gap-2">
                    <button
                      onClick={() => {
                        onCertifyIncident(inc.id);
                        triggerQuickAction(`Incident #${inc.id} certifié souverainement.`);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 font-black border border-emerald-500/30 transition-all text-center flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer active:scale-95"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Certifier</span>
                    </button>

                    <button
                      onClick={() => {
                        onArchiveIncident(inc.id);
                        triggerQuickAction(`Incident #${inc.id} archivé.`);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 hover:bg-rose-500/25 font-black border border-rose-500/30 transition-all text-center flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer active:scale-95"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Archiver</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'reported' && (
        <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
          <Flag className="w-10 h-10 text-[#8A6A12] dark:text-[#D4AF37] mx-auto opacity-70" />
          <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Aucun contenu litigieux signalé</h3>
          <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
            La communauté citoyenne n'a soumis aucun signalement de commentaire ou média abusif.
          </p>
        </div>
      )}

      {/* 3. ONGLET PUBLICATIONS MASQUÉES */}
      {activeSubTab === 'hidden' && (
        <div className="space-y-4">
          {/* Barre de recherche */}
          <div className="flex items-center gap-3 bg-white dark:bg-[#0A0D14] p-3 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
            <Search className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une publication masquée (titre, auteur, ville, mots-clés)…"
              className="w-full bg-transparent text-xs text-gray-900 dark:text-white placeholder-gray-500 outline-none font-sans"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-white font-bold"
              >
                Effacer
              </button>
            )}
          </div>

          {filteredHiddenPubs.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
              <EyeOff className="w-10 h-10 text-[#D4AF37] mx-auto opacity-80" />
              <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">
                {hiddenPubs.length === 0 ? "Aucune publication masquée" : "Aucun résultat trouvé pour cette recherche"}
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
                {hiddenPubs.length === 0 
                  ? "Toutes les publications de la communauté sont actuellement actives et visibles dans le fil public."
                  : "Essayez avec d'autres mots-clés ou réinitialisez le filtre de recherche."
                }
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredHiddenPubs.map(pub => (
                <div 
                  key={pub.id}
                  className="p-5 rounded-3xl bg-white dark:bg-[#0E1322] border-2 border-[#D4AF37]/30 shadow-sm space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    {/* En-tête : Auteur & Statut */}
                    <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        {pub.authorAvatar ? (
                          <img 
                            src={pub.authorAvatar} 
                            alt={getPublicAuthorName(pub)}
                            className="w-8 h-8 rounded-full object-cover border border-amber-500/30 shrink-0" 
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-amber-500/20 text-[#D4AF37] text-xs font-black flex items-center justify-center border border-amber-500/30 shrink-0">
                            {getPublicAuthorName(pub).charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                            {getPublicAuthorName(pub)}
                          </p>
                          <p className="text-[10px] text-gray-500 font-mono truncate">
                            📍 {pub.location?.city || pub.location?.district || 'Abidjan'}
                          </p>
                        </div>
                      </div>

                      <span className="px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-400 text-[10px] font-mono font-black uppercase border border-red-500/30 flex items-center gap-1">
                        <EyeOff className="w-3 h-3" />
                        MASQUÉ
                      </span>
                    </div>

                    {/* Média miniature si présent */}
                    {pub.mediaUrl && (
                      <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black/60 border border-gray-800">
                        {pub.mediaType === 'VIDEO' ? (
                          <video 
                            src={pub.mediaUrl} 
                            className="w-full h-full object-cover" 
                            muted 
                            preload="metadata"
                          />
                        ) : (
                          <img 
                            src={pub.mediaUrl} 
                            alt={pub.title || 'Média'} 
                            className="w-full h-full object-cover" 
                          />
                        )}
                        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-black/70 backdrop-blur-xs text-[9px] font-mono text-white font-bold uppercase">
                          {pub.mediaType || 'PHOTO'}
                        </div>
                      </div>
                    )}

                    {/* Titre & Description */}
                    <div>
                      {pub.title && (
                        <h4 className="text-xs font-black text-gray-900 dark:text-white mb-1">
                          {pub.title}
                        </h4>
                      )}
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed line-clamp-3">
                        {pub.caption || "Aucune description fournie."}
                      </p>
                    </div>

                    {/* Motif de masquage / Signalements */}
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] font-mono text-amber-900 dark:text-amber-300 space-y-1">
                      <div className="flex items-center justify-between font-bold">
                        <span>Signalements reçus :</span>
                        <span className="font-black text-red-600 dark:text-red-400">{pub.reportCount || pub.reportedBy?.length || 0}</span>
                      </div>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                        ID: {pub.id} · Créé le : {pub.createdAt ? new Date(pub.createdAt).toLocaleDateString('fr-FR') : 'Inconnu'}
                      </p>
                    </div>
                  </div>

                  {/* Actions Fondateur : Démasquer & Supprimer */}
                  <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                    <button
                      onClick={() => handleUnhide(pub.id)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-500 hover:to-amber-600 text-black font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 min-h-[42px]"
                      title="Rétablir cette publication dans le fil communautaire public"
                    >
                      <Eye className="w-4 h-4 text-black shrink-0" />
                      <span>Démasquer la publication</span>
                    </button>

                    <button
                      onClick={() => handleDeletePermanent(pub.id)}
                      className="py-2.5 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 font-bold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 min-h-[42px]"
                      title="Supprimer définitivement"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'sentinels' && (
        <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
          <UserX className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
          <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Sentinelles 100% Intègres</h3>
          <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
            Toutes les sentinelles opérationnelles maintiennent un score d'intégrité supérieur à 85%. Aucune sanction requise.
          </p>
        </div>
      )}

      {activeSubTab === 'scams' && (
        <ScamValidationQueue triggerQuickAction={triggerQuickAction} />
      )}

    </div>
  );
};
