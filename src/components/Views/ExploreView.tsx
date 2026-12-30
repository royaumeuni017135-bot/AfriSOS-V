import React, { useState, useEffect } from 'react';
import { 
  Compass, 
  MapPin, 
  ShieldCheck, 
  Users, 
  Store, 
  ChevronRight, 
  Sparkles, 
  Search,
  Building2,
  Ambulance,
  PhoneCall,
  Navigation,
  Lock,
  X,
  Shield,
  Info,
  CheckCircle2,
  Phone,
  Radio,
  ExternalLink
} from 'lucide-react';
import { CityPreset } from '../../types';
import { SentinelService } from '../../services/SentinelService';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { useModuleRegistry, useSubFeature } from '../../context/ModuleRegistryContext';
import { getSafePublicAvatar } from '../../utils/publicIdentity';
import { DirectoryEntry, categoryOf, isOnDutyNow, isAbidjanCommuneId, entryFitsCommune } from '../../shared/directory';
import { CallButton } from '../shared/CallButton';

interface ExploreViewProps {
  selectedCity: CityPreset;
  onOpenMonetization: () => void;
  onBack: () => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  selectedCity,
  onOpenMonetization,
  onBack
}) => {
  const { isModuleOperationalForCitizen, isModuleVisible } = useModuleRegistry();
  // Module « Pharmacies » : désactivé par défaut, visible du Fondateur seul tant qu'il n'est pas activé.
  const pharmaciesOn = isModuleVisible('pharmacies');
  const showSentinel = isModuleOperationalForCitizen('sentinel');
  const showServices = isModuleOperationalForCitizen('services');
  const showPro = isModuleOperationalForCitizen('pro_dashboard');
  const showMonetization = isModuleOperationalForCitizen('monetization');
  const showDistricts = isModuleOperationalForCitizen('explore_districts');
  const showExploreSentinels = isModuleOperationalForCitizen('explore_sentinels');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'districts' | 'services' | 'hubs'>('all');

  // Modals inside ExploreView
  const [activeDistrict, setActiveDistrict] = useState<string | null>(null);
  const [activeService, setActiveService] = useState<any | null>(null);
  const [activeHub, setActiveHub] = useState<any | null>(null);
  const [activeSentinel, setActiveSentinel] = useState<any | null>(null);
  const [activeSentinelsList, setActiveSentinelsList] = useState<any[]>([]);

  // Annuaire saisi par le Fondateur (aucune donnée inventée)
  const [directory, setDirectory] = useState<DirectoryEntry[]>([]);
  const [directoryLoaded, setDirectoryLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    setDirectoryLoaded(false);
    fetch(`/api/directory?cityId=${encodeURIComponent(selectedCity.id)}`)
      .then(r => r.json())
      .then(d => {
        if (!alive) return;
        const all: DirectoryEntry[] = Array.isArray(d?.entries) ? d.entries : [];
        // Dans une commune d'Abidjan : ses fiches + celles d'Abidjan qui la concernent.
        setDirectory(isAbidjanCommuneId(selectedCity.id) ? all.filter(e => entryFitsCommune(e, selectedCity as any)) : all);
      })
      .catch(() => { if (alive) setDirectory([]); })
      .finally(() => { if (alive) setDirectoryLoaded(true); });
    return () => { alive = false; };
  }, [selectedCity.id]);

  useEffect(() => {
    SentinelService.getActiveSentinels().then(list => {
      setActiveSentinelsList(list);
    }).catch(() => {
      setActiveSentinelsList([]);
    });
  }, []);

  // Filter districts based on search
  const filteredDistricts = selectedCity.districts.filter(d => 
    d.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Services utiles : uniquement les fiches saisies par le Fondateur pour cette ville
  const servicesList = directory
    .filter(e => e.kind === 'service' && (pharmaciesOn || e.category !== 'pharmacie') && !(e.category === 'pharmacie' && !isOnDutyNow(e)))
    .sort((x, y) => Number(isOnDutyNow(y)) - Number(isOnDutyNow(x)))
    .map(e => ({
      name: e.name,
      icon: categoryOf(e.category)?.icon || '📍',
      desc: e.description || categoryOf(e.category)?.label || '',
      phone: e.phone,
      address: e.address,
      hours: e.open24h ? 'Ouvert 24h/24' : e.hours,
      onDuty: isOnDutyNow(e),
    }));


  // Liste complète des pharmacies (hors garde), séparée des services : recherche + affichage par paquets.
  const [pharmacyQuery, setPharmacyQuery] = useState('');
  const [pharmacyShown, setPharmacyShown] = useState(30);
  const allPharmacies = directory
    .filter(e => pharmaciesOn && e.category === 'pharmacie' && !isOnDutyNow(e))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map(e => ({ id: e.id, name: e.name, icon: '💊', desc: e.address || 'Pharmacie', phone: e.phone, address: e.address, hours: e.open24h ? 'Ouvert 24h/24' : e.hours, onDuty: false }));
  const pq = pharmacyQuery.trim().toLowerCase();
  const matchedPharmacies = pq ? allPharmacies.filter(p => `${p.name} ${p.address}`.toLowerCase().includes(pq)) : allPharmacies;

  const filteredServices = servicesList.filter(s =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.desc.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Lieux stratégiques : fiches du Fondateur ; à défaut, les numéros d'urgence nationaux (sans lieu précis)
  const hubIcon = (cat: string) => (cat === 'hopital' ? Ambulance : cat === 'police' ? ShieldCheck : Building2);
  const hubColor = (cat: string) => (cat === 'hopital' ? 'text-red-500 light:text-red-600' : cat === 'police' ? 'text-blue-500 light:text-blue-600' : 'text-amber-500 light:text-amber-600');
  const directoryHubs = directory.filter(e => e.kind === 'hub').map(e => ({
    name: e.name,
    type: categoryOf(e.category)?.label || 'Lieu',
    icon: hubIcon(e.category),
    color: hubColor(e.category),
    badge: e.open24h ? 'Ouvert 24h/24' : (e.hours || (e.address ? e.address : '')),
    phone: e.phone,
    address: e.address,
  }));
  const nationalHubs = [
    { name: 'SAMU — Urgences médicales', type: 'Santé Urgence', icon: Ambulance, color: 'text-red-500 light:text-red-600', badge: 'Numéro national', phone: '185', address: '' },
    { name: 'Police secours', type: 'Sécurité Publique', icon: ShieldCheck, color: 'text-blue-500 light:text-blue-600', badge: 'Numéro national', phone: '170 / 110', address: '' },
    { name: 'Sapeurs-pompiers', type: 'Secours Civils', icon: Building2, color: 'text-amber-500 light:text-amber-600', badge: 'Numéro national', phone: '180', address: '' },
  ];
  const strategicHubs = directoryHubs.length > 0 ? directoryHubs : nationalHubs;

  return (
    <div className="w-full min-h-full px-3.5 sm:px-6 py-3 pb-36 space-y-5 sm:space-y-7 animate-in fade-in duration-200 touch-pan-y overscroll-y-contain [webkit-overflow-scrolling:touch]">
      
      {/* Header Partagé */}
      <PageHeader
        className="!-mx-3.5 sm:!-mx-6 !-mt-3 !-top-3"
        title={`Métropole de ${selectedCity.name}`}
        subtitle={`${selectedCity.districts.length} quartiers & axes de surveillance active`}
        icon={Compass}
        onBack={onBack}
        rightAction={
          showMonetization ? (
            <button
              onClick={onOpenMonetization}
              className="relative before:absolute before:-inset-[7px] before:content-[''] flex items-center gap-[4px] text-[11px] leading-[14px] font-extrabold h-[30px] px-[10px] py-[4px] rounded-[10px] bg-[var(--gold)]/20 text-[var(--gold)] border border-[var(--gold)]/40 hover:bg-[var(--gold)]/30 active:scale-95 transition-all shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-[14px] h-[14px] shrink-0" />
              <span className="hidden sm:inline">Marketplace</span>
              <span className="sm:hidden">Pro</span>
            </button>
          ) : undefined
        }
      />

      {/* Search Bar Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[var(--card)] border border-[var(--gold)]/30 light:border-[var(--card-border)] shadow-xs space-y-3">
        {/* Search Bar & Filters */}
        <div className="space-y-2.5">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-gray-400 light:text-[#8C867E] absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un quartier, service ou lieu..."
              className="w-full pl-11 pr-4 py-3 sm:py-3.5 rounded-2xl bg-white/5 light:bg-black/[0.02] border border-[var(--card-border)] text-xs text-[var(--text-primary)] placeholder-gray-500 focus:border-[var(--gold)] outline-none transition-all min-h-[48px]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 text-xs text-gray-400 hover:text-white px-2 py-1 rounded-lg"
              >
                Effacer
              </button>
            )}
          </div>

          {/* Quick Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 touch-pan-x">
            {[
              { id: 'all', label: 'Tout explorer', visible: true },
              { id: 'districts', label: `Quartiers (${selectedCity.districts.length})`, visible: showDistricts },
              { id: 'services', label: 'Services 24/7', visible: showServices },
              { id: 'hubs', label: 'Lieux de secours', visible: true }
            ].filter(chip => chip.visible).map((chip) => {
              const active = selectedFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  onClick={() => setSelectedFilter(chip.id as any)}
                  className={`text-[11px] font-bold px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all border shrink-0 min-h-[36px] flex items-center ${
                    active
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-xs'
                      : 'bg-[#141414] light:bg-[#FAF8F3] text-gray-300 light:text-[#57524D] border-gray-800 light:border-[#E5E0D5] hover:border-gray-700'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 1. Quartiers Populaires & Surveillance */}
      {showDistricts && (selectedFilter === 'all' || selectedFilter === 'districts') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#D4AF37]" />
              <span>Quartiers & Surveillance Territoriale</span>
            </h2>
            <span className="text-[11px] font-bold text-[#D4AF37] light:text-[#A98720]">
              {filteredDistricts.length} sur {selectedCity.districts.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {filteredDistricts.slice(0, 8).map((district) => (
              <div
                key={district}
                onClick={() => setActiveDistrict(district)}
                className="p-4 sm:p-4.5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between shadow-sm hover:border-[#D4AF37]/50 active:scale-[0.98] transition-all cursor-pointer min-h-[64px]"
              >
                <div className="flex items-center gap-3 min-w-0 pr-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 light:bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4 text-emerald-400 light:text-emerald-600" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-[#171513] dark:text-white truncate">
                      {district}
                    </h3>
                    <p className="text-[10px] text-emerald-400 light:text-emerald-600 font-bold flex items-center gap-1 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 light:bg-emerald-600 shrink-0 animate-pulse" />
                      <span className="truncate">Secteur Sécurisé • Surveillance active</span>
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-500 light:text-[#8C867E] shrink-0" />
              </div>
            ))}

            {filteredDistricts.length === 0 && (
              <div className="col-span-full p-6 text-center rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-400 text-xs">
                Aucun quartier ne correspond à votre recherche.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Sentinelles Actives du Secteur */}
      {showSentinel && showExploreSentinels && (selectedFilter === 'all' || selectedFilter === 'districts') && (
        <div className="p-4 sm:p-6 rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-black text-[#171513] dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Sentinelles Actives en Garde</span>
            </h2>
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30">
              4 gardes en ligne
            </span>
          </div>

          <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar py-1 touch-pan-x scroll-smooth">
            {activeSentinelsList.length === 0 ? (
              <div className="w-full py-6 text-center text-xs text-gray-400 bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-2xl">
                Aucune sentinelle active dans ce secteur pour le moment.
              </div>
            ) : (
              activeSentinelsList.map((sent) => (
                <div
                  key={sent.userId || sent.id}
                  onClick={() => setActiveSentinel(sent)}
                  className="snap-center shrink-0 w-36 sm:w-44 p-4 rounded-2xl bg-[#141414] light:bg-[#F8F5EE] border border-gray-800 light:border-[#E5E0D5] text-center space-y-2 active:scale-[0.97] transition-all min-h-[148px] flex flex-col items-center justify-center shadow-xs cursor-pointer hover:border-[#D4AF37]"
                >
                  <div className="relative">
                    <div className="w-12 h-12 rounded-full bg-[#D4AF37]/20 border-2 border-[#D4AF37] flex items-center justify-center font-bold text-sm text-[#D4AF37]">
                      {(sent.name || sent.fullName || 'S')[0]}
                    </div>
                    <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#141414] light:border-[#F8F5EE]" />
                  </div>
                  <div className="w-full min-w-0">
                    <h3 className="text-xs font-extrabold text-[#171513] dark:text-white truncate">
                      {sent.name || sent.fullName || 'Sentinelle'}
                    </h3>
                    <span className="text-[10px] text-[#D4AF37] light:text-[#A98720] font-bold block mt-0.5">
                      {sent.rankTitle || sent.level || 'Sentinelle Active'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. Services Utiles Locaux */}
      {showServices && (selectedFilter === 'all' || selectedFilter === 'services') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-2">
              <Store className="w-4 h-4 text-[#D4AF37]" />
              <span>Services Utiles & Intervention 24/7</span>
            </h2>
            <span className="text-[11px] font-bold text-[#D4AF37] light:text-[#A98720]">Agréés AfriSOS</span>
          </div>

          {directoryLoaded && filteredServices.length === 0 && (
            <p data-testid="services-empty" className="text-center text-[11px] text-gray-400 light:text-[#6B6661] py-6 rounded-2xl border border-dashed border-gray-800 light:border-[#E5E0D5]">
              Bientôt disponible : les services utiles de {selectedCity.name} seront ajoutés ici.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            {filteredServices.map((srv) => (
              <div
                key={`${srv.name}-${srv.phone}`}
                onClick={() => setActiveService(srv)}
                className="p-4 sm:p-5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center gap-4 min-h-[80px] shadow-sm hover:border-[#D4AF37] active:scale-[0.98] transition-all cursor-pointer group"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 light:bg-[#D4AF37]/20 border border-[#D4AF37]/30 flex items-center justify-center text-2xl shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                  {srv.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#171513] dark:text-white truncate">
                    {srv.name}
                  </h3>
                  <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-0.5 truncate">
                    {srv.onDuty && <span className="text-emerald-400 font-bold mr-1">De garde ·</span>}{srv.desc}
                  </p>
                </div>
                <ChevronRight className="w-4.5 h-4.5 text-gray-500 light:text-[#8C867E] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </div>
            ))}
          </div>
        </div>
      )}


      {/* 3 bis. Toutes les pharmacies (liste complète, séparée des pharmacies de garde) */}
      {showServices && (selectedFilter === 'all' || selectedFilter === 'services') && allPharmacies.length > 0 && (
        <div data-testid="all-pharmacies" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-2">
              <span>💊</span><span>Toutes les pharmacies ({allPharmacies.length})</span>
            </h2>
          </div>
          <input
            data-testid="all-pharmacies-search"
            value={pharmacyQuery}
            onChange={(ev) => { setPharmacyQuery(ev.target.value); setPharmacyShown(30); }}
            placeholder="Chercher une pharmacie ou un quartier…"
            className="w-full rounded-xl border border-gray-800 light:border-[#E5E0D5] bg-[#0E0E0E] light:bg-white px-3 py-2.5 text-xs"
          />
          {matchedPharmacies.length === 0 && <p className="text-center text-[11px] text-gray-400 light:text-[#6B6661] py-4">Aucune pharmacie ne correspond.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {matchedPharmacies.slice(0, pharmacyShown).map((p) => (
              <div key={p.id} onClick={() => setActiveService(p)} className="p-3.5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center gap-3 cursor-pointer">
                <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-xl shrink-0">💊</div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-extrabold text-[#171513] dark:text-white truncate">{p.name}</h3>
                  <p className="text-[11px] text-gray-400 light:text-[#6B6661] truncate">{p.desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-500 light:text-[#8C867E] shrink-0" />
              </div>
            ))}
          </div>
          {matchedPharmacies.length > pharmacyShown && (
            <button type="button" data-testid="all-pharmacies-more" onClick={() => setPharmacyShown(n => n + 30)} className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 text-[#D4AF37] light:text-[#8A6A12] font-bold text-xs cursor-pointer">
              Afficher plus ({matchedPharmacies.length - pharmacyShown} restantes)
            </button>
          )}
        </div>
      )}

      {/* 4. Points Stratégiques & Lieux de Secours */}
      {(selectedFilter === 'all' || selectedFilter === 'hubs') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-gray-400 light:text-[#6B6661] uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#D4AF37]" />
              <span>Points Stratégiques & Secours de la Métropole</span>
            </h2>
          </div>

          <div className="space-y-3">
            {strategicHubs.map((hub, idx) => {
              const IconComp = hub.icon;
              return (
                <div
                  key={idx}
                  onClick={() => setActiveHub(hub)}
                  className="p-4 sm:p-5 rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between gap-4 shadow-sm hover:border-[#D4AF37]/50 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className={`w-11 h-11 rounded-2xl bg-gray-900 light:bg-[#F5F2EB] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-center shrink-0 ${hub.color}`}>
                      <IconComp className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#171513] dark:text-white truncate">
                          {hub.name}
                        </h3>
                      </div>
                      <p className="text-[11px] text-gray-400 light:text-[#6B6661] mt-0.5 flex items-center gap-2">
                        <span>{hub.type}</span>
                        <span>•</span>
                        <span className="text-[#D4AF37] light:text-[#A98720] font-bold">{hub.badge}</span>
                      </p>
                    </div>
                  </div>
                  <Navigation className="w-4 h-4 text-[#D4AF37] shrink-0" />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Marketplace Teaser Banner */}
      {showPro && showMonetization && (
        <div 
          onClick={onOpenMonetization}
          className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#1A160B] to-[#0E0E0E] light:from-[#F8F5EC] light:to-[#FFFFFF] border border-[#D4AF37]/50 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer active:scale-[0.98] transition-all min-h-[88px]"
        >
          <div className="min-w-0 pr-2 space-y-1">
            <span className="text-[10px] font-black text-[#D4AF37] light:text-[#A98720] uppercase font-mono tracking-widest block">
              AFRISOS MARKETPLACE & VTC
            </span>
            <h3 className="text-sm sm:text-base font-black text-[#171513] dark:text-white font-serif">
              Chauffeurs VTC & Offres Partenaires Pro
            </h3>
            <p className="text-xs text-gray-300 light:text-[#57524D]">
              Découvrez les offres de mobilité et abonnements professionnels dans la métropole.
            </p>
          </div>
          <div className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-black shrink-0 self-end sm:self-auto shadow-xs">
            Voir les offres
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP / MODALES DÉDIÉES (FERMETURE AVEC CROIX -> RESTE SUR LA PAGE EXPLORER)
          ========================================================================= */}

      {/* MODALE 1 : FICHE DU QUARTIER */}
      {activeDistrict && (
        <div 
          data-desktop-overlay="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setActiveDistrict(null)}
        >
          <div 
            className="w-full max-w-md bg-[#0A0A0A] light:bg-[#FFFDF8] border border-[#D4AF37]/40 rounded-3xl p-5 sm:p-6 shadow-2xl relative text-[#171513] dark:text-white space-y-4 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-5 h-5 text-emerald-400 light:text-emerald-600 shrink-0" />
                <h3 className="text-base font-black text-[#171513] dark:text-white truncate font-serif">
                  {activeDistrict}
                </h3>
              </div>
              <button 
                onClick={() => setActiveDistrict(null)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-white/5 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-[#141414] light:bg-[#F8F5EE] border border-emerald-500/30 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Statut Sécurité</span>
                  <span className="text-xs font-black text-emerald-400 light:text-emerald-700 flex items-center gap-1.5 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Zone Sous Surveillance Active
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-[#D4AF37] px-2.5 py-1 rounded-full bg-[#D4AF37]/10">
                  {selectedCity.name}
                </span>
              </div>

              <div className="text-xs text-gray-300 light:text-[#57524D] leading-relaxed">
                Le secteur <strong>{activeDistrict}</strong> bénéficie de la veille citoyenne AfriSOS.
              </div>

              <div className="pt-2 flex flex-col gap-2">
                {showMonetization && (
                  <button
                    onClick={() => {
                      setActiveDistrict(null);
                      onOpenMonetization();
                    }}
                    className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all"
                  >
                    <Shield className="w-4 h-4" />
                    <span>Demander une patrouille prioritaire</span>
                  </button>
                )}
                <button
                  onClick={() => setActiveDistrict(null)}
                  className="w-full py-2.5 rounded-xl bg-white/5 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] font-bold text-xs text-gray-300 light:text-[#171513]"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALE 2 : FICHE DU SERVICE */}
      {activeService && (
        <div 
          data-desktop-overlay="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setActiveService(null)}
        >
          <div 
            className="w-full max-w-md bg-[#0A0A0A] light:bg-[#FFFDF8] border border-[#D4AF37]/40 rounded-3xl p-5 sm:p-6 shadow-2xl relative text-[#171513] dark:text-white space-y-4 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-2xl">{activeService.icon}</span>
                <h3 className="text-base font-black text-[#171513] dark:text-white truncate font-serif">
                  {activeService.name}
                </h3>
              </div>
              <button 
                onClick={() => setActiveService(null)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-white/5 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                {activeService.desc && <p className="text-xs text-gray-300 light:text-[#57524D] leading-relaxed">{activeService.desc}</p>}
                {activeService.address && <p className="text-[11px] text-gray-400 light:text-[#6B6661]">📍 {activeService.address}</p>}
                {activeService.hours && <p className="text-[11px] text-gray-400 light:text-[#6B6661]">🕒 {activeService.hours}</p>}
                {activeService.onDuty && <p className="text-[11px] text-emerald-400 font-bold">✅ De garde actuellement</p>}
              </div>

              {activeService.phone && (<div className="p-3.5 rounded-2xl bg-[#141414] light:bg-[#F8F5EE] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between text-xs font-bold">
                <span className="text-gray-400">Assistance téléphonique :</span>
                <span className="text-[#D4AF37] font-mono">{activeService.phone}</span>
              </div>)}
              {activeService.phone && (
                <CallButton phone={String(activeService.phone)} label={activeService.name} testId="service-call" className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2">
                  <Phone className="w-4 h-4" />
                  <span>Appeler</span>
                </CallButton>
              )}

              <div className="pt-2 flex flex-col gap-2">
                {showMonetization && (
                  <button
                    onClick={() => {
                      setActiveService(null);
                      onOpenMonetization();
                    }}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#E6C65A] to-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Réserver / Voir les offres Pro</span>
                  </button>
                )}
                <button
                  onClick={() => setActiveService(null)}
                  className="w-full py-2.5 rounded-xl bg-white/5 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] font-bold text-xs text-gray-300 light:text-[#171513]"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALE 3 : FICHE LIEU STRATÉGIQUE */}
      {activeHub && (
        <div 
          data-desktop-overlay="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setActiveHub(null)}
        >
          <div 
            className="w-full max-w-md bg-[#0A0A0A] light:bg-[#FFFDF8] border border-[#D4AF37]/40 rounded-3xl p-5 sm:p-6 shadow-2xl relative text-[#171513] dark:text-white space-y-4 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E5E0D5] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Building2 className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-base font-black text-[#171513] dark:text-white truncate font-serif">
                  {activeHub.name}
                </h3>
              </div>
              <button 
                onClick={() => setActiveHub(null)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-white/5 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs p-3 rounded-2xl bg-[#141414] light:bg-[#F8F5EE]">
                <span className="text-gray-400">Catégorie :</span>
                <span className="font-bold text-[#171513] dark:text-white">{activeHub.type}</span>
              </div>

              {activeHub.phone && (
                <div className="flex items-center justify-between text-xs p-3 rounded-2xl bg-[#141414] light:bg-[#F8F5EE]">
                  <span className="text-gray-400">Numéro direct d'urgence :</span>
                  <span className="font-mono font-bold text-red-400">{activeHub.phone}</span>
                </div>
              )}

              <div className="pt-2 flex flex-col gap-2">
                {activeHub.address && <p className="text-[11px] text-gray-400 light:text-[#6B6661]">📍 {activeHub.address}</p>}
                {activeHub.phone && <a
                  href={`tel:${activeHub.phone.split('/')[0].trim()}`}
                  className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all"
                >
                  <Phone className="w-4 h-4" />
                  <span>Appeler ({activeHub.phone})</span>
                </a>}
                <button
                  onClick={() => setActiveHub(null)}
                  className="w-full py-2.5 rounded-xl bg-white/5 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] font-bold text-xs text-gray-300 light:text-[#171513]"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALE 4 : FICHE SENTINELLE */}
      {activeSentinel && (
        <div 
          data-desktop-overlay="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setActiveSentinel(null)}
        >
          <div 
            className="w-full max-w-md bg-[#0A0A0A] light:bg-[#FFFDF8] border border-[#D4AF37]/40 rounded-3xl p-5 sm:p-6 shadow-2xl relative text-[#171513] dark:text-white space-y-4 animate-in zoom-in-95 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              onClick={() => setActiveSentinel(null)}
              aria-label="Fermer"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/5 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>

            <img 
              src={getSafePublicAvatar(activeSentinel, activeSentinel.avatar)} 
              alt={activeSentinel.name} 
              className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-[#D4AF37] shadow-lg"
            />

            <div>
              <h3 className="text-base font-black text-[#171513] dark:text-white">
                {activeSentinel.name}
              </h3>
              <p className="text-xs text-[#D4AF37] font-bold mt-0.5">
                Sentinelle Civile - {activeSentinel.level}
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-[#141414] light:bg-[#F8F5EE] border border-gray-800 text-xs text-gray-300 light:text-[#57524D]">
              Présente en garde active dans la métropole de {selectedCity.name}. Contribution citoyenne certifiée.
            </div>

            <button
              onClick={() => setActiveSentinel(null)}
              className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs shadow-md"
            >
              Fermer la fiche
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
