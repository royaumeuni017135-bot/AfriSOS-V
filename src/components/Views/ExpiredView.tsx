import React, { useState, useMemo } from 'react';
import { 
  ArrowLeft, 
  Clock, 
  MapPin, 
  AlertTriangle, 
  Search, 
  Lock, 
  Calendar, 
  Newspaper, 
  Car, 
  Droplets, 
  Flame, 
  Zap, 
  Image as ImageIcon,
  Video,
  Archive,
  Info
} from 'lucide-react';
import { Incident, CityPreset, CitizenPublication, IncidentType } from '../../types';
import { 
  isIncidentExpired, 
  getIncidentExpirationDate, 
  isPublicationExpired, 
  getPublicationExpirationDate 
} from '../../services/IncidentExpirationService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { IncidentRepository } from '../../repositories/IncidentRepository';

interface ExpiredViewProps {
  incidents: Incident[];
  onBack: () => void;
  selectedCity: CityPreset;
}

type FilterTab = 'ALL' | 'INCIDENTS' | 'PUBLICATIONS';

interface ExpiredItem {
  id: string;
  type: 'INCIDENT' | 'PUBLICATION';
  title: string;
  description: string;
  locationText: string;
  city: string;
  district?: string;
  createdAt: string;
  expiredAt: Date;
  incidentType?: IncidentType;
  mediaType?: 'PHOTO' | 'VIDEO' | 'TEXT';
  mediaUrl?: string;
  authorName?: string;
}

export const ExpiredView: React.FC<ExpiredViewProps> = ({
  incidents: propIncidents,
  onBack,
  selectedCity
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [allIncidents, setAllIncidents] = useState<Incident[]>(() => {
    return propIncidents && propIncidents.length > 0 ? propIncidents : IncidentRepository.getAll();
  });
  const [allPublications, setAllPublications] = useState<CitizenPublication[]>(() => {
    try {
      return PublicationRepository.getAll();
    } catch {
      return [];
    }
  });

  // Souscription en temps réel aux dépôts pour mettre à jour la vue dynamiquement
  React.useEffect(() => {
    const unsubInc = IncidentRepository.subscribe(() => {
      setAllIncidents(IncidentRepository.getAll());
    });
    const unsubPub = PublicationRepository.subscribe((pubs) => {
      setAllPublications(pubs);
    });
    return () => {
      if (unsubInc) unsubInc();
      if (unsubPub) unsubPub();
    };
  }, []);

  // Détection et structuration des incidents et publications expirés
  const expiredItems = useMemo<ExpiredItem[]>(() => {
    const items: ExpiredItem[] = [];

    // 1. Incidents expirés
    allIncidents.forEach(inc => {
      if (isIncidentExpired(inc)) {
        const expDate = getIncidentExpirationDate(inc);
        const locParts = [inc.location.addressName, inc.location.district, inc.location.city].filter(Boolean);
        items.push({
          id: `inc_${inc.id}`,
          type: 'INCIDENT',
          title: inc.title || 'Signalement clôturé',
          description: inc.description || '',
          locationText: locParts.join(', ') || inc.location.city,
          city: inc.location.city,
          district: inc.location.district,
          createdAt: inc.createdAt,
          expiredAt: expDate,
          incidentType: inc.type,
          mediaUrl: inc.mediaUrl,
          authorName: inc.authorName || 'Citoyen AfriSOS'
        });
      }
    });

    // 2. Publications expirées
    allPublications.forEach(pub => {
      if (isPublicationExpired(pub, allIncidents)) {
        const expDate = getPublicationExpirationDate(pub, allIncidents);
        const locParts = [pub.location?.addressName, pub.location?.district, pub.location?.city].filter(Boolean);
        items.push({
          id: `pub_${pub.id}`,
          type: 'PUBLICATION',
          title: pub.caption || (pub.mediaType === 'PHOTO' ? 'Photo de terrain' : 'Vidéo de terrain'),
          description: pub.caption || 'Contenu visuel archivé',
          locationText: locParts.join(', ') || selectedCity.name,
          city: pub.location?.city || selectedCity.name,
          district: pub.location?.district,
          createdAt: pub.createdAt,
          expiredAt: expDate,
          mediaType: pub.mediaType,
          mediaUrl: pub.mediaUrl,
          authorName: pub.authorName || 'Sentinelle Citoyenne'
        });
      }
    });

    // Tri par date d'expiration la plus récente
    return items.sort((a, b) => b.expiredAt.getTime() - a.expiredAt.getTime());
  }, [allIncidents, allPublications, selectedCity.name]);

  // Filtrage par onglet et recherche
  const filteredItems = useMemo(() => {
    let result = expiredItems;

    if (activeTab === 'INCIDENTS') {
      result = result.filter(item => item.type === 'INCIDENT');
    } else if (activeTab === 'PUBLICATIONS') {
      result = result.filter(item => item.type === 'PUBLICATION');
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(item => 
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.locationText.toLowerCase().includes(q) ||
        (item.district && item.district.toLowerCase().includes(q))
      );
    }

    return result;
  }, [expiredItems, activeTab, searchQuery]);

  const counts = useMemo(() => ({
    all: expiredItems.length,
    incidents: expiredItems.filter(i => i.type === 'INCIDENT').length,
    publications: expiredItems.filter(i => i.type === 'PUBLICATION').length
  }), [expiredItems]);

  const getIncidentIcon = (type?: IncidentType) => {
    switch (type) {
      case 'accident': return <Car className="w-4 h-4 text-amber-500" />;
      case 'inondation': return <Droplets className="w-4 h-4 text-blue-500" />;
      case 'incendie': return <Flame className="w-4 h-4 text-red-500" />;
      case 'coupure': return <Zap className="w-4 h-4 text-[#D4AF37]" />;
      default: return <AlertTriangle className="w-4 h-4 text-orange-500" />;
    }
  };

  const formatDate = (date: Date | string) => {
    try {
      const d = typeof date === 'string' ? new Date(date) : date;
      if (isNaN(d.getTime())) return 'Date inconnue';
      return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Date inconnue';
    }
  };

  return (
    <div className="min-h-screen bg-[#08080A] light:bg-[#FAF8F5] text-[#171513] dark:text-white pb-28">
      {/* Top Header */}
      <div className="sticky top-0 z-30 bg-[#0E0E10]/95 light:bg-[#FFFFFF]/95 backdrop-blur-md border-b border-gray-800 light:border-[#E5E0D5] px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <button
            onClick={onBack}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white/10 light:bg-gray-100 hover:bg-white/20 light:hover:bg-gray-200 flex items-center justify-center transition-all active:scale-95 text-[#171513] dark:text-white shrink-0"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>

          <div className="flex-1 text-center px-2">
            <div className="flex items-center justify-center gap-1.5">
              <Archive className="w-4 h-4 text-amber-400" />
              <h1 className="text-sm font-black uppercase tracking-wider font-mono text-[#171513] dark:text-white">
                Alertes & Publications Expirées
              </h1>
            </div>
            <p className="text-[10px] text-gray-400 light:text-[#7A746E]">
              Historique en lecture seule • Aucun vote ni modification
            </p>
          </div>

          <div className="w-10 shrink-0" />
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Info Card */}
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-relaxed text-gray-300 light:text-[#4A4641]">
            <strong className="text-amber-300 light:text-amber-700">Règles de clôture :</strong> Les alertes et signalements sont automatiquement clôturés dès l'expiration de leur fenêtre de validité. Ces données sont conservées ici pour mémoire et transparence territoriale.
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 light:text-[#8C867E] absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par quartier, commune ou motif..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#141416] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none transition-colors"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'ALL'
                ? 'bg-[#D4AF37] text-black shadow-sm font-black'
                : 'bg-[#141416] light:bg-[#FFFFFF] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            Tous ({counts.all})
          </button>
          <button
            onClick={() => setActiveTab('INCIDENTS')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'INCIDENTS'
                ? 'bg-[#D4AF37] text-black shadow-sm font-black'
                : 'bg-[#141416] light:bg-[#FFFFFF] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            Incidents ({counts.incidents})
          </button>
          <button
            onClick={() => setActiveTab('PUBLICATIONS')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'PUBLICATIONS'
                ? 'bg-[#D4AF37] text-black shadow-sm font-black'
                : 'bg-[#141416] light:bg-[#FFFFFF] text-gray-400 light:text-[#6B6661] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            Publications ({counts.publications})
          </button>
        </div>

        {/* List of Expired Items */}
        {filteredItems.length === 0 ? (
          <div className="text-center py-16 px-4 rounded-3xl bg-[#101012] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-3">
            <span className="text-4xl block">📭</span>
            <h3 className="text-sm font-bold text-gray-200 light:text-[#171513]">
              Aucun événement expiré
            </h3>
            <p className="text-xs text-gray-400 light:text-[#7A746E] max-w-sm mx-auto">
              {searchQuery
                ? 'Aucun résultat ne correspond à votre recherche parmi les archives.'
                : 'Toutes les alertes et publications en cours sont actives et visibles dans le fil principal.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map(item => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 relative overflow-hidden shadow-sm"
              >
                {/* Bandeau d'en-tête de carte */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-800/80 light:bg-gray-100 text-gray-400 light:text-gray-600 text-[10px] font-bold border border-gray-700/60 light:border-gray-200">
                      <Clock className="w-3 h-3 text-gray-400" />
                      <span>Expiré</span>
                    </span>

                    {item.type === 'INCIDENT' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 text-[10px] font-semibold border border-blue-500/20">
                        {getIncidentIcon(item.incidentType)}
                        <span className="capitalize">{item.incidentType || 'Incident'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 text-[10px] font-semibold border border-purple-500/20">
                        {item.mediaType === 'VIDEO' ? <Video className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                        <span>Publication</span>
                      </span>
                    )}
                  </div>

                  <span className="text-[10px] text-gray-500 light:text-gray-400 font-mono">
                    ID: {item.id.replace(/^(inc_|pub_)/, '')}
                  </span>
                </div>

                {/* Titre et description */}
                <div>
                  <h3 className="text-xs font-bold text-[#171513] dark:text-white leading-snug">
                    {item.title}
                  </h3>
                  {item.description && item.description !== item.title && (
                    <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>

                {/* Média en lecture seule si présent */}
                {item.mediaUrl && (
                  <div className="rounded-xl overflow-hidden bg-black/40 border border-gray-800 max-h-48 flex items-center justify-center">
                    <img 
                      src={item.mediaUrl} 
                      alt="Preuve archivée" 
                      className="w-full h-44 object-cover opacity-80"
                      loading="lazy"
                    />
                  </div>
                )}

                {/* Métadonnées : Lieu, Date création, Date expiration */}
                <div className="pt-2 border-t border-gray-800/80 light:border-[#E5E0D5] grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] text-gray-400 light:text-[#7A746E]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{item.locationText}</span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <Calendar className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                    <span className="truncate">Signalé : {formatDate(item.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0 sm:col-span-2 text-amber-400/90 light:text-amber-700">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate font-semibold">
                      Clôturé & Expiré le : {formatDate(item.expiredAt)}
                    </span>
                  </div>
                </div>

                {/* Mention légale stricte lecture seule (aucune action possible) */}
                <div className="p-2 rounded-xl bg-black/30 light:bg-gray-50 border border-gray-800/60 light:border-gray-200 flex items-center justify-between text-[9px] text-gray-500 light:text-[#8C867E]">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-gray-400" />
                    <span>Archive définitive • Lecture seule</span>
                  </div>
                  <span>Auteur : {item.authorName}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
