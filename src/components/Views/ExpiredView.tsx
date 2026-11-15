import React, { useState, useMemo } from 'react';
import { 
  ArrowLeft, 
  Clock, 
  MapPin, 
  AlertTriangle, 
  Search, 
  Lock, 
  Calendar, 
  Car, 
  Droplets, 
  Flame, 
  Zap, 
  AlertOctagon,
  ShieldAlert,
  Activity,
  Image as ImageIcon,
  Video,
  Archive,
  Info,
  ChevronDown
} from 'lucide-react';
import { Incident, CityPreset, CitizenPublication, IncidentType } from '../../types';
import { 
  isIncidentExpired, 
  getIncidentExpirationDate, 
  isPublicationExpired, 
  getPublicationExpirationDate 
} from '../../services/IncidentExpirationService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { IncidentRepository, isMockIncident } from '../../repositories/IncidentRepository';
import { DatePickerCalendar, formatDateToKey, formatKeyToHuman } from '../shared/DatePickerCalendar';

interface ExpiredViewProps {
  incidents?: Incident[];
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

interface DayGroup {
  key: string;
  label: string;
  date: Date;
  items: ExpiredItem[];
}

/**
 * Formate le jour calendaire selon le fuseau horaire de l'utilisateur :
 * "Aujourd'hui", "Hier", "Avant-hier", ou "Lundi 21 septembre"
 */
function getDayGroupInfo(date: Date): { key: string; label: string; date: Date } {
  const now = new Date();
  
  // Normalisation minuit local
  const dMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const diffDays = Math.round((todayMidnight.getTime() - dMidnight.getTime()) / (1000 * 60 * 60 * 24));
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  if (diffDays === 0) {
    return { key, label: "Aujourd'hui", date: dMidnight };
  } else if (diffDays === 1) {
    return { key, label: "Hier", date: dMidnight };
  } else if (diffDays === 2) {
    return { key, label: "Avant-hier", date: dMidnight };
  } else {
    const formatted = date.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
    });
    const label = formatted.charAt(0).toUpperCase() + formatted.slice(1);
    return { key, label, date: dMidnight };
  }
}

export const ExpiredView: React.FC<ExpiredViewProps> = ({
  incidents: propIncidents,
  onBack,
  selectedCity
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState<number>(25);
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string | null>(null);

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

  // Abonnement temps réel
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

  // Extraction complète des éléments expirés (incidents & publications)
  const expiredItems = useMemo<ExpiredItem[]>(() => {
    const items: ExpiredItem[] = [];

    // 1. Incidents expirés
    allIncidents.forEach(inc => {
      if (isMockIncident(inc)) return;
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

    // Tri absolu : du plus récent au plus ancien par date d'expiration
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

    if (calendarSelectedDate) {
      result = result.filter(item => {
        if (!item.expiredAt || isNaN(item.expiredAt.getTime())) return false;
        return formatDateToKey(item.expiredAt) === calendarSelectedDate;
      });
    }

    return result;
  }, [expiredItems, activeTab, searchQuery, calendarSelectedDate]);

  // Répartition des dates d'expiration pour les pastilles du calendrier
  const expiredDatesCount = useMemo<Record<string, number>>(() => {
    const countsMap: Record<string, number> = {};
    expiredItems.forEach(item => {
      if (item.expiredAt && !isNaN(item.expiredAt.getTime())) {
        const key = formatDateToKey(item.expiredAt);
        countsMap[key] = (countsMap[key] || 0) + 1;
      }
    });
    return countsMap;
  }, [expiredItems]);

  // Regroupement par jour calendaire
  const dayGroups = useMemo<DayGroup[]>(() => {
    const groupsMap = new Map<string, { label: string; date: Date; items: ExpiredItem[] }>();

    // Prendre les éléments paginés
    const sliced = filteredItems.slice(0, visibleCount);

    sliced.forEach((item) => {
      const { key, label, date } = getDayGroupInfo(item.expiredAt);
      if (!groupsMap.has(key)) {
        groupsMap.set(key, { label, date, items: [] });
      }
      groupsMap.get(key)!.items.push(item);
    });

    // Convertir en tableau trié du jour le plus récent au plus ancien
    return Array.from(groupsMap.entries()).map(([key, value]) => ({
      key,
      label: value.label,
      date: value.date,
      items: value.items.sort((a, b) => b.expiredAt.getTime() - a.expiredAt.getTime())
    })).sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [filteredItems, visibleCount]);

  const counts = useMemo(() => ({
    all: expiredItems.length,
    incidents: expiredItems.filter(i => i.type === 'INCIDENT').length,
    publications: expiredItems.filter(i => i.type === 'PUBLICATION').length
  }), [expiredItems]);

  const renderTypeBadge = (item: ExpiredItem) => {
    if (item.type === 'INCIDENT') {
      switch (item.incidentType) {
        case 'accident':
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 light:text-amber-800 text-[10px] font-bold border border-amber-500/30">
              <Car className="w-3 h-3" />
              <span>Accident</span>
            </span>
          );
        case 'inondation':
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-400 light:text-blue-800 text-[10px] font-bold border border-blue-500/30">
              <Droplets className="w-3 h-3" />
              <span>Inondation</span>
            </span>
          );
        case 'incendie':
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-400 light:text-red-800 text-[10px] font-bold border border-red-500/30">
              <Flame className="w-3 h-3" />
              <span>Incendie</span>
            </span>
          );
        case 'route_bloquee':
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-400 light:text-orange-800 text-[10px] font-bold border border-orange-500/30">
              <ShieldAlert className="w-3 h-3" />
              <span>Route bloquée</span>
            </span>
          );
        case 'trafic':
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-yellow-500/15 text-yellow-400 light:text-yellow-800 text-[10px] font-bold border border-yellow-500/30">
              <Activity className="w-3 h-3" />
              <span>Gros trafic</span>
            </span>
          );
        case 'coupure':
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-[#D4AF37] light:text-[#8C6D1F] text-[10px] font-bold border border-[#D4AF37]/30">
              <Zap className="w-3 h-3" />
              <span>Coupure</span>
            </span>
          );
        case 'danger':
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 light:text-rose-800 text-[10px] font-bold border border-rose-500/30">
              <AlertOctagon className="w-3 h-3" />
              <span>Danger</span>
            </span>
          );
        default:
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-500/15 text-gray-300 light:text-gray-800 text-[10px] font-bold border border-gray-500/30">
              <AlertTriangle className="w-3 h-3" />
              <span>Incident</span>
            </span>
          );
      }
    } else {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-400 light:text-purple-800 text-[10px] font-bold border border-purple-500/30">
          {item.mediaType === 'VIDEO' ? <Video className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
          <span>{item.mediaType === 'VIDEO' ? 'Vidéo Citoyenne' : 'Photo Citoyenne'}</span>
        </span>
      );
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
    <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#08080A] light:bg-[#FAF8F5] text-[#171513] dark:text-white pb-36">
      {/* Top Header Fixe */}
      <div className="afrisos-safe-header sticky top-0 z-30 bg-[#0E0E10]/95 light:bg-[#FFFFFF]/95 backdrop-blur-md border-b border-gray-800 light:border-[#E5E0D5] px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <button
            onClick={onBack}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/10 light:bg-gray-100 hover:bg-white/20 light:hover:bg-gray-200 flex items-center justify-center transition-all active:scale-95 text-[#171513] dark:text-white shrink-0 cursor-pointer"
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
              Archives territoriales par date • Lecture seule
            </p>
          </div>

          <div className="w-10 shrink-0" />
        </div>
      </div>

      {/* Container Principal */}
      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Info Card */}
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-relaxed text-gray-300 light:text-[#4A4641]">
            <strong className="text-amber-300 light:text-amber-700">Registre d'archivage :</strong> Tous les incidents et publications clôturés sont conservés ici de façon permanente par ordre chronologique.
          </div>
        </div>

        {/* Barre de recherche */}
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 light:text-[#8C867E] absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleCount(25);
            }}
            placeholder="Rechercher par mot-clé, commune, quartier ou motif..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#141416] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none transition-colors"
          />
        </div>

        {/* Onglets de filtrage */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => { setActiveTab('ALL'); setVisibleCount(25); }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'ALL'
                ? 'bg-[#D4AF37] text-black shadow-sm font-black'
                : 'bg-[#141416] light:bg-[#FFFFFF] text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            Tous ({counts.all})
          </button>
          <button
            onClick={() => { setActiveTab('INCIDENTS'); setVisibleCount(25); }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'INCIDENTS'
                ? 'bg-[#D4AF37] text-black shadow-sm font-black'
                : 'bg-[#141416] light:bg-[#FFFFFF] text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            Incidents ({counts.incidents})
          </button>
          <button
            onClick={() => { setActiveTab('PUBLICATIONS'); setVisibleCount(25); }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'PUBLICATIONS'
                ? 'bg-[#D4AF37] text-black shadow-sm font-black'
                : 'bg-[#141416] light:bg-[#FFFFFF] text-gray-400 light:text-[#44403C] hover:text-white light:hover:text-[#171513] border border-gray-800 light:border-[#E5E0D5]'
            }`}
          >
            Publications ({counts.publications})
          </button>
        </div>

        {/* Navigation Calendrier dans les archives */}
        <DatePickerCalendar
          selectedDate={calendarSelectedDate}
          onSelectDate={(d) => {
            setCalendarSelectedDate(d);
            setVisibleCount(25);
          }}
          highlightedDates={expiredDatesCount}
          title="Archives par calendrier"
          subtitle={
            calendarSelectedDate
              ? `Archives du ${formatKeyToHuman(calendarSelectedDate)}`
              : "Sélectionnez un jour pour filtrer les archives"
          }
          collapsible={true}
          defaultExpanded={true}
        />

        {/* Liste des groupes de jours */}
        {dayGroups.length === 0 ? (
          <div className="text-center py-16 px-4 rounded-3xl bg-[#101012] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-3">
            <span className="text-4xl block">📭</span>
            <h3 className="text-sm font-bold text-gray-200 light:text-[#171513]">
              {calendarSelectedDate 
                ? `Aucun événement expiré le ${formatKeyToHuman(calendarSelectedDate)}`
                : 'Aucun événement expiré'}
            </h3>
            <p className="text-xs text-gray-400 light:text-[#7A746E] max-w-sm mx-auto">
              {calendarSelectedDate
                ? "Aucune archive n'a été enregistrée à cette date précise."
                : searchQuery
                ? 'Aucun résultat ne correspond à votre recherche dans les archives.'
                : 'Tous les signalements actuels sont encore actifs dans leur fenêtre de validité.'}
            </p>
            {calendarSelectedDate && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setCalendarSelectedDate(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#C29F30] text-black font-black text-xs transition-all active:scale-95 cursor-pointer min-h-[40px]"
                >
                  Voir toutes les archives
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {dayGroups.map(group => (
              <div key={group.key} className="space-y-3">
                {/* En-tête de date collant (Sticky) */}
                <div data-testid="expired-date-bar" style={{ top: 'calc(68px + var(--safe-top, 0px))' }} className="sticky z-20 py-2 px-3.5 rounded-xl bg-[#121216]/95 light:bg-[#F2EFE9]/95 backdrop-blur-md border border-gray-800/90 light:border-[#DCD7CB] flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#8C6D1F]" />
                    <span className="text-xs font-black uppercase font-mono text-[#D4AF37] light:text-[#8C6D1F] tracking-wide">
                      {group.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-gray-400 light:text-[#6B6661]">
                    {group.items.length} élément{group.items.length > 1 ? 's' : ''}
                  </span>
                </div>

                {/* Éléments de la journée */}
                <div className="space-y-3">
                  {group.items.map(item => (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-3 relative overflow-hidden shadow-xs transition-all"
                    >
                      {/* En-tête de la carte */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-800/80 light:bg-gray-100 text-gray-400 light:text-gray-600 text-[10px] font-bold border border-gray-700/60 light:border-gray-200">
                            <Clock className="w-3 h-3 text-gray-400" />
                            <span>Expiré</span>
                          </span>

                          {renderTypeBadge(item)}
                        </div>

                        <span className="text-[9px] text-gray-500 light:text-gray-400 font-mono shrink-0">
                          {item.id.replace(/^(inc_|pub_)/, '')}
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

                      {/* Aperçu média si disponible */}
                      {item.mediaUrl && (
                        <div className="rounded-xl overflow-hidden bg-black/40 border border-gray-800 max-h-48 flex items-center justify-center" style={{ backgroundColor: '#09090b' }}>
                          <img 
                            src={item.mediaUrl} 
                            alt="Média archivé" 
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                            style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                            className="w-full h-44 object-cover opacity-80 select-none"
                            loading="lazy"
                          />
                        </div>
                      )}

                      {/* Métadonnées : Lieu, Heures */}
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

                      {/* Mention lecture seule */}
                      <div className="p-2 rounded-xl bg-black/30 light:bg-gray-50 border border-gray-800/60 light:border-gray-200 flex items-center justify-between text-[9px] text-gray-500 light:text-[#8C867E]">
                        <div className="flex items-center gap-1.5">
                          <Lock className="w-3 h-3 text-gray-400" />
                          <span>Archive définitive • Lecture seule</span>
                        </div>
                        <span className="truncate max-w-[140px]">{item.authorName}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {/* Chargement progressif */}
            {filteredItems.length > visibleCount && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount(prev => prev + 25)}
                  className="px-5 py-2.5 rounded-2xl bg-[#141418] light:bg-white border border-gray-800 light:border-[#DCD7CB] hover:border-[#D4AF37] text-xs font-bold text-[#171513] dark:text-white flex items-center justify-center gap-2 mx-auto cursor-pointer transition-all active:scale-95 shadow-sm"
                >
                  <span>Afficher plus d'archives ({filteredItems.length - visibleCount} restantes)</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
