import PartnerChoiceSettingsPanel from './PartnerChoiceSettingsPanel';
import DirectoryManager from './DirectoryManager';
import React, { useState, useEffect } from 'react';
import { 
  Wrench, 
  Search, 
  Filter, 
  CheckCircle2, 
  Clock, 
  EyeOff, 
  Eye, 
  Edit3, 
  Save, 
  X, 
  Users, 
  Phone, 
  MapPin, 
  AlertTriangle, 
  Zap, 
  Check, 
  XCircle, 
  Truck, 
  Car, 
  Key, 
  Bike, 
  Fuel, 
  Cross, 
  Stethoscope, 
  Shield, 
  UserCheck, 
  Navigation, 
  Droplet, 
  Disc, 
  RefreshCw,
  Sliders,
  DollarSign,
  Percent,
  ListOrdered,
  Archive,
  ArchiveRestore
} from 'lucide-react';
import { ServiceModel, ServiceRequest, ServiceRequestStatus, ServiceCatalogStatus, Partner } from '../../types';
import { ServiceCatalogService } from '../../services/ServiceCatalogService';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import { PartnerService } from '../../services/PartnerService';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';
import { PartnerApplicationsCenter, usePendingPartnerApplications } from './PartnerApplicationsCenter';

interface FounderServicesCenterProps {
  currentUserEmail?: string;
  triggerQuickAction?: (msg: string) => void;
}

const ICON_MAP: Record<string, React.ElementType> = {
  Car,
  Truck,
  Wrench,
  Disc,
  Zap,
  Key,
  Bike,
  Fuel,
  Cross,
  Stethoscope,
  Shield,
  UserCheck,
  Navigation,
  Droplet
};

export const FounderServicesCenter: React.FC<FounderServicesCenterProps> = ({
  currentUserEmail = 'SUPREME_FOUNDER',
  triggerQuickAction
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'catalog' | 'requests' | 'partners' | 'directory'>('catalog');
  const pendingPartnerApplications = usePendingPartnerApplications();
  
  // Catalog State
  const [services, setServices] = useState<ServiceModel[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ServiceCatalogStatus>('ALL');
  const [editingService, setEditingService] = useState<ServiceModel | null>(null);
  const [editForm, setEditForm] = useState<{
    name: string;
    description: string;
    estimatedPrice: number;
    commissionRate: number;
    order: number;
    status: ServiceCatalogStatus;
  }>({
    name: '',
    description: '',
    estimatedPrice: 3000,
    commissionRate: 10,
    order: 1,
    status: 'COMING_SOON'
  });
  const [isSaving, setIsSaving] = useState(false);

  // Partners State
  const [allPartners, setAllPartners] = useState<Partner[]>([]);

  // Requests State
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [requestFilter, setRequestFilter] = useState<string>('ALL');
  const [assigningRequestId, setAssigningRequestId] = useState<string | null>(null);
  const [selectedPartnerForAssign, setSelectedPartnerForAssign] = useState<string>('');

  // 1. Subscribe to Real-Time Catalog
  useEffect(() => {
    setCatalogLoading(true);
    const unsubscribeCatalog = ServiceCatalogService.subscribeToCatalog((updated) => {
      setServices(updated);
      setCatalogLoading(false);
    });

    // Fetch Partners
    PartnerService.getAllPartners(true).then((p) => {
      setAllPartners(p);
    });

    // Subscribe to Real-Time Requests
    const unsubscribeRequests = ServiceRequestService.subscribeAllRequests((reqs) => {
      setRequests(reqs);
    });

    return () => {
      unsubscribeCatalog();
      unsubscribeRequests();
    };
  }, []);

  const handleStartEdit = (service: ServiceModel) => {
    setEditingService(service);
    setEditForm({
      name: service.name || service.nom || '',
      description: service.description || '',
      estimatedPrice: service.estimatedPrice ?? service.price ?? 3000,
      commissionRate: service.commissionRate ?? 10,
      order: service.order ?? service.ordre ?? 1,
      status: service.status || service.statut || 'COMING_SOON'
    });
  };

  const handleSaveServiceEdit = async () => {
    if (!editingService) return;
    setIsSaving(true);

    const success = await ServiceCatalogService.updateService(
      editingService.serviceId,
      {
        name: editForm.name,
        description: editForm.description,
        estimatedPrice: Number(editForm.estimatedPrice),
        commissionRate: Number(editForm.commissionRate),
        order: Number(editForm.order),
        status: editForm.status
      },
      currentUserEmail,
      editingService
    );

    setIsSaving(false);
    if (success) {
      if (triggerQuickAction) {
        triggerQuickAction(`Service "${editForm.name}" mis à jour (${editForm.status}, ${editForm.estimatedPrice} XOF)`);
      }
      setEditingService(null);
    }
  };

  const handleQuickToggleStatus = async (service: ServiceModel, newStatus: ServiceCatalogStatus) => {
    const success = await ServiceCatalogService.updateService(
      service.serviceId,
      { status: newStatus },
      currentUserEmail,
      service
    );
    if (success && triggerQuickAction) {
      triggerQuickAction(`Statut de "${service.name}" passé à ${newStatus}`);
    }
  };

  const handleAssignAndStatusChange = async (
    request: ServiceRequest,
    newStatus: ServiceRequestStatus,
    partnerId?: string
  ) => {
    const targetPartnerId = partnerId || request.assignedPartnerId || selectedPartnerForAssign || 'part_001';
    const success = await ServiceRequestService.assignPartnerAndStatusByFounder(
      request.requestId,
      targetPartnerId,
      newStatus,
      currentUserEmail,
      request.status
    );

    if (success) {
      setAssigningRequestId(null);
      setSelectedPartnerForAssign('');
      if (triggerQuickAction) {
        triggerQuickAction(`Demande ${request.requestId} passée à ${newStatus}`);
      }
    }
  };

  // Filtered Services
  const filteredServices = services.filter((s) => {
    const nameMatch = (s.name || s.nom || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                      (s.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                      (s.category || '').toLowerCase().includes(searchQuery.toLowerCase());
    const statusMatch = statusFilter === 'ALL' || s.status === statusFilter || s.statut === statusFilter;
    return nameMatch && statusMatch;
  });

  const { archiveDoc, unarchiveDoc, notificationState } = useFounderPendingCounts();
  const isArchived = (id: string) => Boolean(notificationState.archived?.[id]);
  const activeRequests = requests.filter(r => !isArchived(r.requestId));
  const archivedRequests = requests.filter(r => isArchived(r.requestId));

  const filteredRequests = requestFilter === 'ARCHIVED'
    ? archivedRequests
    : requestFilter === 'ALL'
    ? activeRequests
    : activeRequests.filter((r) => r.status === requestFilter);

  // Helper to count active real partners per category
  const getPartnersForCategory = (category: string) => {
    const catUpper = (category || '').toUpperCase();
    return allPartners.filter(p => p.serviceCategories?.some(c => c.toUpperCase() === catUpper));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* HEADER SECTION */}
      <div className="p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-2">
                Pôle Souverain : Services & Prestataires
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
                  15 Services Souverains
                </span>
              </h2>
              <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">
                Gestion du catalogue Firestore en temps réel, assignation de prestataires réels et traçabilité dans deploymentAuditLogs.
              </p>
            </div>
          </div>
        </div>

        {/* SUB-TABS SELECTOR */}
        <div className="flex flex-wrap items-center gap-2 bg-[#000000] light:bg-[#EDE7DA] p-1 rounded-xl border border-[#181818] light:border-[#D8D0C2] self-stretch md:self-auto">
          <button
            onClick={() => setActiveSubTab('catalog')}
            className={`flex-1 min-w-[44%] md:min-w-0 md:flex-initial px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-all ${
              activeSubTab === 'catalog'
                ? 'bg-[#D4AF37] text-black shadow-sm'
                : 'text-[#B8B3A5] light:text-[#756F66] hover:text-[#F5F1E6]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Catalogue ({services.length})</span>
          </button>
          
          <button
            onClick={() => setActiveSubTab('requests')}
            className={`flex-1 min-w-[44%] md:min-w-0 md:flex-initial px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-all ${
              activeSubTab === 'requests'
                ? 'bg-[#D4AF37] text-black shadow-sm'
                : 'text-[#B8B3A5] light:text-[#756F66] hover:text-[#F5F1E6]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Demandes Citoyennes ({requests.length})</span>
          </button>

          <button
            data-testid="founder-partner-applications-tab"
            onClick={() => setActiveSubTab('partners')}
            className={`flex-1 min-w-[44%] md:min-w-0 md:flex-initial px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-all ${
              activeSubTab === 'partners'
                ? 'bg-[#D4AF37] text-black shadow-sm'
                : 'text-[#B8B3A5] light:text-[#756F66] hover:text-[#F5F1E6]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Candidatures prestataires</span>
            {pendingPartnerApplications > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center">
                {pendingPartnerApplications}
              </span>
            )}
          </button>
          <button
            data-testid="founder-directory-tab"
            onClick={() => setActiveSubTab('directory')}
            className={`flex-1 min-w-[44%] md:min-w-0 md:flex-initial px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 transition-all ${
              activeSubTab === 'directory'
                ? 'bg-[#D4AF37] text-black shadow-sm'
                : 'text-[#B8B3A5] light:text-[#756F66] hover:text-[#F5F1E6]'
            }`}
          >
            <span>📍 Annuaire métropole</span>
          </button>
        </div>
      </div>

      {activeSubTab === 'directory' && <DirectoryManager />}

      {/* ======================= SUB-TAB 1: CATALOGUE ======================= */}
      {activeSubTab === 'catalog' && (
        <div className="space-y-4">
          
          {/* Controls Bar */}
          <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[#B8B3A5] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer par nom, catégorie, description..."
                className="w-full bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl pl-9 pr-3 py-2 text-xs text-[#F5F1E6] light:text-[#2D2821] placeholder-[#B8B3A5]/60 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
              <span className="text-[11px] text-[#B8B3A5] font-bold shrink-0 mr-1">Statut :</span>
              {(['ALL', 'ACTIVE', 'COMING_SOON', 'HIDDEN'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase transition-all shrink-0 ${
                    statusFilter === st
                      ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                      : 'bg-[#000000] light:bg-[#EDE7DA] text-[#B8B3A5] light:text-[#756F66] border border-[#181818] light:border-[#D8D0C2] hover:text-[#F5F1E6]'
                  }`}
                >
                  {st === 'ALL' ? 'Tous' : st === 'ACTIVE' ? 'Actifs' : st === 'COMING_SOON' ? 'Bientôt' : 'Masqués'}
                </button>
              ))}
            </div>
          </div>

          {/* Catalog Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredServices.map((service) => {
              const IconComp = ICON_MAP[service.icon] || Wrench;
              const catPartners = getPartnersForCategory(service.category);
              const realActivePartners = catPartners.filter(p => !p.isDemo && p.status === 'ACTIVE' && p.availability === 'AVAILABLE');
              const demoPartners = catPartners.filter(p => p.isDemo);

              const isHidden = service.status === 'HIDDEN' || service.statut === 'HIDDEN';
              const isComingSoon = service.status === 'COMING_SOON' || service.statut === 'COMING_SOON';
              const isActive = service.status === 'ACTIVE' || service.statut === 'ACTIVE';

              return (
                <div
                  key={service.serviceId}
                  className={`p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border transition-all flex flex-col justify-between gap-4 ${
                    isHidden
                      ? 'border-rose-950/60 bg-rose-950/10 opacity-75'
                      : isComingSoon
                      ? 'border-amber-950/60 bg-amber-950/10'
                      : 'border-[#181818] light:border-[#D8D0C2] hover:border-[#D4AF37]/50'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className={`p-2.5 rounded-xl border ${
                          isActive 
                            ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800' 
                            : isComingSoon
                            ? 'bg-amber-950/40 text-amber-400 border-amber-800'
                            : 'bg-rose-950/40 text-rose-400 border-rose-800'
                        }`}>
                          <IconComp className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-black text-sm text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-1.5">
                            {service.name}
                            <span className="text-[10px] font-mono font-normal text-[#B8B3A5]">
                              #{service.order}
                            </span>
                          </h3>
                          <span className="text-[10px] font-mono text-[#D4AF37] uppercase tracking-wider block">
                            {service.category}
                          </span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        isActive
                          ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800'
                          : isComingSoon
                          ? 'bg-amber-950/60 text-amber-400 border-amber-800'
                          : 'bg-rose-950/60 text-rose-400 border-rose-800'
                      }`}>
                        {isActive ? 'Actif' : isComingSoon ? 'Bientôt' : 'Masqué'}
                      </span>
                    </div>

                    {/* Description */}
                    <p className="text-xs text-[#B8B3A5] light:text-[#756F66] leading-relaxed line-clamp-2">
                      {service.description}
                    </p>

                    {/* Key Metrics Box */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#181818] light:border-[#D8D0C2]">
                      <div className="bg-[#000000] light:bg-[#EDE7DA] p-2 rounded-xl border border-[#181818] light:border-[#D8D0C2]">
                        <span className="text-[9px] text-[#B8B3A5] font-bold block uppercase">Prix Estimatif</span>
                        <span className="text-xs font-black text-[#D4AF37] font-mono">
                          {(service.estimatedPrice || 3000).toLocaleString('fr-FR')} XOF
                        </span>
                      </div>

                      <div className="bg-[#000000] light:bg-[#EDE7DA] p-2 rounded-xl border border-[#181818] light:border-[#D8D0C2]">
                        <span className="text-[9px] text-[#B8B3A5] font-bold block uppercase">Commission</span>
                        <span className="text-xs font-black text-sky-400 font-mono">
                          {service.commissionRate || 10}%
                        </span>
                      </div>
                    </div>

                    {/* Associated Real & Demo Partners */}
                    <div className="p-2.5 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-[#B8B3A5]">
                        <span className="font-bold flex items-center gap-1">
                          <Users className="w-3 h-3 text-[#D4AF37]" />
                          Prestataires Réels Actifs :
                        </span>
                        <span className={`font-black font-mono ${realActivePartners.length > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {realActivePartners.length} dispo
                        </span>
                      </div>

                      {demoPartners.length > 0 && (
                        <div className="flex items-center justify-between text-[10px] text-[#B8B3A5]/70 pt-1 border-t border-[#181818] light:border-[#D8D0C2]">
                          <span>Données de Démo (exclues citoyen) :</span>
                          <span className="font-mono text-xs">{demoPartners.length} profil(s)</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-2 border-t border-[#181818] light:border-[#D8D0C2] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {isActive ? (
                        <button
                          onClick={() => handleQuickToggleStatus(service, 'COMING_SOON')}
                          className="p-1.5 rounded-lg bg-amber-950/40 border border-amber-800/80 text-amber-400 hover:bg-amber-900/60 text-[10px] font-bold flex items-center gap-1"
                          title="Passer en COMING_SOON"
                        >
                          <Clock className="w-3 h-3" />
                          <span>Pause</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleQuickToggleStatus(service, 'ACTIVE')}
                          className="p-1.5 rounded-lg bg-emerald-950/40 border border-emerald-800/80 text-emerald-400 hover:bg-emerald-900/60 text-[10px] font-bold flex items-center gap-1"
                          title="Activer pour les citoyens"
                        >
                          <Check className="w-3 h-3" />
                          <span>Activer</span>
                        </button>
                      )}

                      {isHidden ? (
                        <button
                          onClick={() => handleQuickToggleStatus(service, 'COMING_SOON')}
                          className="p-1.5 rounded-lg bg-blue-950/40 border border-blue-800/80 text-blue-400 hover:bg-blue-900/60 text-[10px] font-bold flex items-center gap-1"
                          title="Afficher en Bientôt Disponible"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Démasquer</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleQuickToggleStatus(service, 'HIDDEN')}
                          className="p-1.5 rounded-lg bg-rose-950/40 border border-rose-800/80 text-rose-400 hover:bg-rose-900/60 text-[10px] font-bold flex items-center gap-1"
                          title="Masquer complètement du citoyen"
                        >
                          <EyeOff className="w-3 h-3" />
                          <span>Masquer</span>
                        </button>
                      )}
                    </div>

                    <button
                      onClick={() => handleStartEdit(service)}
                      className="py-1.5 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs flex items-center gap-1 shadow-xs transition-transform active:scale-95"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================= SUB-TAB 2: DEMANDES TEMPS RÉEL ======================= */}
      {activeSubTab === 'requests' && (
        <div className="space-y-4">
          
          {/* Status Filter Tabs */}
          <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex items-center gap-2 overflow-x-auto pb-2">
            <span className="text-[11px] text-[#B8B3A5] font-bold shrink-0 mr-1">Statut Demande :</span>
            {(['ALL', 'SEARCHING', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ARCHIVED'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setRequestFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase transition-all shrink-0 ${
                  requestFilter === st
                    ? 'bg-[#D4AF37] text-black shadow-xs font-black'
                    : 'bg-[#000000] light:bg-[#EDE7DA] text-[#B8B3A5] light:text-[#756F66] border border-[#181818] light:border-[#D8D0C2] hover:text-[#F5F1E6]'
                }`}
              >
                {st === 'ALL' ? 'Toutes' : st === 'ARCHIVED' ? `Archivées (${archivedRequests.length})` : st}
              </button>
            ))}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-2">
              <Zap className="w-8 h-8 text-[#B8B3A5] mx-auto opacity-50" />
              <h4 className="font-bold text-sm text-[#F5F1E6] light:text-[#2D2821]">Aucune demande pour ce filtre</h4>
              <p className="text-xs text-[#B8B3A5]">Les demandes créées par les citoyens apparaîtront ici instantanément.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => {
                const isSearching = req.status === 'SEARCHING';
                const isAccepted = req.status === 'ACCEPTED';
                const isEnRoute = req.status === 'EN_ROUTE';
                const isArrived = req.status === 'ARRIVED';
                const isCompleted = req.status === 'COMPLETED';
                const isCancelled = req.status === 'CANCELLED';

                const catPartners = getPartnersForCategory(req.category);

                return (
                  <div
                    key={req.requestId}
                    className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-3"
                  >
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-[#D4AF37]">
                            {req.requestId}
                          </span>
                          <span className="text-[10px] text-[#B8B3A5] font-mono">
                            {new Date(req.createdAt).toLocaleString('fr-FR')}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] text-[#F5F1E6] light:text-[#2D2821]">
                            {req.category}
                          </span>
                        </div>
                        <p className="text-xs text-[#B8B3A5]">
                          Citoyen ID: <span className="font-mono text-[#F5F1E6]">{req.userId}</span> • Urgence: <span className="font-bold text-[#D4AF37]">{req.urgency}</span>
                        </p>
                      </div>

                      {/* Status Badge */}
                      <span className={`text-xs font-black uppercase px-2.5 py-1 rounded-full border ${
                        isCompleted
                          ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800'
                          : isCancelled
                          ? 'bg-rose-950/60 text-rose-400 border-rose-800'
                          : isSearching
                          ? 'bg-amber-950/60 text-amber-400 border-amber-800 animate-pulse'
                          : 'bg-sky-950/60 text-sky-400 border-sky-800'
                      }`}>
                        {req.status}
                      </span>
                    </div>

                    {/* Details Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-[#000000] light:bg-[#EDE7DA] p-3 rounded-xl border border-[#181818] light:border-[#D8D0C2]">
                      <div>
                        <span className="text-[10px] text-[#B8B3A5] block uppercase font-bold">Lieu d'Intervention</span>
                        <span className="font-bold text-[#F5F1E6] light:text-[#2D2821] truncate block">
                          {req.location?.address || 'Zone Abidjan'}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-[#B8B3A5] block uppercase font-bold">Prix Estimatif</span>
                        <span className="font-black text-[#D4AF37] font-mono">
                          {(req.estimatedPrice || 3000).toLocaleString('fr-FR')} XOF
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-[#B8B3A5] block uppercase font-bold">Prestataire Assigné</span>
                        <span className="font-mono text-emerald-400 font-bold block truncate">
                          {req.assignedPartnerId || 'Non assigné (En recherche)'}
                        </span>
                      </div>
                    </div>

                    {/* Founder Operation Actions */}
                    <div className="pt-2 border-t border-[#181818] light:border-[#D8D0C2] flex flex-wrap items-center justify-between gap-2">
                      {/* Assign Partner Selector */}
                      <div className="flex items-center gap-2">
                        <select
                          value={selectedPartnerForAssign || req.assignedPartnerId || ''}
                          onChange={(e) => setSelectedPartnerForAssign(e.target.value)}
                          className="bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl px-2.5 py-1.5 text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]"
                        >
                          <option value="">Sélectionner un prestataire réel...</option>
                          {catPartners.map(p => (
                            <option key={p.partnerId} value={p.partnerId}>
                              {p.displayName} {p.isDemo ? '(Démo)' : '(Réel)'} - {p.availability}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* State Transition Buttons */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isSearching && (
                          <button
                            onClick={() => handleAssignAndStatusChange(req, 'ACCEPTED')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] flex items-center gap-1 active:scale-95 shadow-xs"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accepter & Assigner</span>
                          </button>
                        )}

                        {isAccepted && (
                          <button
                            onClick={() => handleAssignAndStatusChange(req, 'EN_ROUTE')}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-[11px] flex items-center gap-1 active:scale-95 shadow-xs"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>En Route</span>
                          </button>
                        )}

                        {isEnRoute && (
                          <button
                            onClick={() => handleAssignAndStatusChange(req, 'ARRIVED')}
                            className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-[11px] flex items-center gap-1 active:scale-95 shadow-xs"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Arrivé sur place</span>
                          </button>
                        )}

                        {(isArrived || isAccepted || isEnRoute) && (
                          <button
                            onClick={() => handleAssignAndStatusChange(req, 'COMPLETED')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] flex items-center gap-1 active:scale-95 shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Terminer Mission</span>
                          </button>
                        )}

                        {!isCompleted && !isCancelled && (
                          <button
                            onClick={() => handleAssignAndStatusChange(req, 'CANCELLED')}
                            className="px-2 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-800 text-rose-400 font-extrabold text-[11px] flex items-center gap-1 active:scale-95"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Annuler</span>
                          </button>
                        )}

                        {isArchived(req.requestId) ? (
                          <button
                            onClick={async () => {
                              await unarchiveDoc(req.requestId);
                              triggerQuickAction?.(`Demande #${req.requestId} restaurée.`);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-emerald-600/20 text-emerald-400 font-extrabold text-[11px] flex items-center gap-1 active:scale-95 cursor-pointer"
                          >
                            <ArchiveRestore className="w-3.5 h-3.5" />
                            <span>Désarchiver</span>
                          </button>
                        ) : (
                          <button
                            onClick={async () => {
                              await archiveDoc(req.requestId);
                              triggerQuickAction?.(`Demande #${req.requestId} archivée (retirée du badge).`);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white font-extrabold text-[11px] flex items-center gap-1 active:scale-95 cursor-pointer"
                            title="Archiver cette demande (retire du badge sans suppression)"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            <span>Archiver</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================= EDIT SERVICE MODAL ======================= */}
      {editingService && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37] p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-150">
            
            <div className="flex items-center justify-between border-b border-[#181818] light:border-[#D8D0C2] pb-3">
              <div className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="font-extrabold text-sm text-[#F5F1E6] light:text-[#2D2821]">
                  Modifier le Service : {editingService.name}
                </h3>
              </div>
              <button
                onClick={() => setEditingService(null)}
                className="p-1 rounded-lg text-[#B8B3A5] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#B8B3A5] mb-1">Nom du Service</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl px-3 py-2 text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#B8B3A5] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl px-3 py-2 text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#B8B3A5] mb-1">Prix Estimatif (XOF)</label>
                  <input
                    type="number"
                    value={editForm.estimatedPrice}
                    onChange={(e) => setEditForm({ ...editForm, estimatedPrice: Number(e.target.value) })}
                    className="w-full bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl px-3 py-2 text-[#D4AF37] font-mono font-bold focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#B8B3A5] mb-1">Commission (%)</label>
                  <input
                    type="number"
                    value={editForm.commissionRate}
                    onChange={(e) => setEditForm({ ...editForm, commissionRate: Number(e.target.value) })}
                    className="w-full bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl px-3 py-2 text-sky-400 font-mono font-bold focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#B8B3A5] mb-1">Ordre d'Affichage</label>
                  <input
                    type="number"
                    value={editForm.order}
                    onChange={(e) => setEditForm({ ...editForm, order: Number(e.target.value) })}
                    className="w-full bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl px-3 py-2 text-[#F5F1E6] font-mono focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#B8B3A5] mb-1">Statut Souverain</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as ServiceCatalogStatus })}
                    className="w-full bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] rounded-xl px-3 py-2 text-[#F5F1E6] light:text-[#2D2821] font-bold focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="ACTIVE">ACTIVE (Visible & Commandable)</option>
                    <option value="COMING_SOON">COMING_SOON (Grisé - Bientôt dispo)</option>
                    <option value="HIDDEN">HIDDEN (Masqué complètement)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#181818] light:border-[#D8D0C2]">
              <button
                onClick={() => setEditingService(null)}
                className="px-4 py-2 rounded-xl bg-[#000000] light:bg-[#EDE7DA] text-[#B8B3A5] hover:text-white text-xs font-extrabold"
              >
                Annuler
              </button>
              <button
                onClick={handleSaveServiceEdit}
                disabled={isSaving}
                className="px-5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black text-xs font-black flex items-center gap-2 active:scale-95 shadow-md"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Enregistrer & Auditer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Candidatures prestataires, validation / rejet avec motif, offres d'abonnement */}
      {activeSubTab === 'partners' && (
          <div className="space-y-4">
            <PartnerChoiceSettingsPanel />
            <PartnerApplicationsCenter />
          </div>
        )}

    </div>
  );
};
