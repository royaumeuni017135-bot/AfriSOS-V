import React, { useState } from 'react';
import { 
  Building2, Car, Users, Shield, Sparkles, Plus, CheckCircle2, 
  AlertTriangle, Lock, Trash2, Edit3, UserPlus, FileText, Activity, Check, X
} from 'lucide-react';
import { 
  getStoredBusinessAccount, createBusinessAccount, getStoredFleets, 
  getStoredVehicles, addVehicle, updateVehicleStatus, deleteVehicle, 
  getStoredMembers, addBusinessMember 
} from '../../services/proBusinessService';
import { getStoredUserPlan } from '../../services/businessService';
import { BUSINESS_PLANS } from '../../config/businessPlans';
import { BusinessAccount, Vehicle, BusinessMember, SectorType, VehicleType } from '../../types';
import { PaywallModal } from '../PaywallModal';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { useSubFeature } from '../../context/ModuleRegistryContext';

interface ProDashboardViewProps {
  onOpenPlans: () => void;
  onBack?: () => void;
}

export const ProDashboardView: React.FC<ProDashboardViewProps> = ({ onOpenPlans, onBack }) => {
  const fleetSub = useSubFeature('pro_fleet_monitoring');
  const zoneAlertsSub = useSubFeature('pro_zone_alerts');

  const userPlan = getStoredUserPlan();
  const isEligible = userPlan.planId === 'PRO' || userPlan.planId === 'ENTERPRISE';

  const [businessAccount, setBusinessAccount] = useState<BusinessAccount | null>(getStoredBusinessAccount());
  const [vehicles, setVehicles] = useState<Vehicle[]>(businessAccount ? getStoredVehicles(businessAccount.id) : []);
  const [members, setMembers] = useState<BusinessMember[]>(businessAccount ? getStoredMembers(businessAccount.id) : []);
  const [fleets] = useState(businessAccount ? getStoredFleets(businessAccount.id) : []);

  // Modals & form state
  const [showPaywall, setShowPaywall] = useState(!isEligible);
  const [showCreateAccountModal, setShowCreateAccountModal] = useState(false);
  const [showAddVehicleModal, setShowAddVehicleModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);

  // New Business Form
  const [companyName, setCompanyName] = useState('');
  const [sector, setSector] = useState<SectorType>('Transport');
  const [contactEmail, setContactEmail] = useState('contact@entreprise.pro');
  const [rccm, setRccm] = useState('');

  // New Vehicle Form
  const [vehName, setVehName] = useState('');
  const [vehType, setVehType] = useState<VehicleType>('Taxi');
  const [vehReg, setVehReg] = useState('');

  // New Member Form
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<'ADMIN' | 'MEMBER'>('MEMBER');

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    const newBiz = createBusinessAccount(companyName, sector, contactEmail, 'current_user', rccm);
    setBusinessAccount(newBiz);
    setVehicles(getStoredVehicles(newBiz.id));
    setMembers(getStoredMembers(newBiz.id));
    setShowCreateAccountModal(false);
  };

  const handleAddVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehName.trim() || !businessAccount) return;
    addVehicle({
      fleetId: fleets[0]?.id || 'fleet_default',
      businessId: businessAccount.id,
      name: vehName,
      type: vehType,
      registration: vehReg || undefined,
      status: 'ACTIF'
    });
    setVehicles(getStoredVehicles(businessAccount.id));
    setVehName('');
    setVehReg('');
    setShowAddVehicleModal(false);
  };

  const handleInviteMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !memberEmail.trim() || !businessAccount) return;
    addBusinessMember(businessAccount.id, {
      id: `mem_${Date.now()}`,
      businessId: businessAccount.id,
      userId: `usr_${Math.floor(Math.random() * 90000)}`,
      name: memberName,
      email: memberEmail,
      role: memberRole,
      status: 'active',
      createdAt: new Date().toISOString()
    });
    setMembers(getStoredMembers(businessAccount.id));
    setMemberName('');
    setMemberEmail('');
    setShowInviteModal(false);
  };

  if (!isEligible && showPaywall) {
    return (
      <div className="w-full max-w-2xl mx-auto pb-28 space-y-4 animate-in fade-in duration-200">
        {onBack && (
          <div className="flex items-center gap-2 pb-2">
            <AndroidBackButton onClick={onBack} label="Quitter l'Espace Pro" />
          </div>
        )}
        <div className="p-6 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFDF7] border border-[#D4AF37]/50 shadow-xl space-y-4 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] flex items-center justify-center">
            <Building2 className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-serif font-black text-white light:text-gray-900">
            Espace Pro & Flottes AfriSOS
          </h2>
          <p className="text-xs text-gray-300 light:text-gray-700 leading-relaxed">
            La gestion centralisée de flottes, véhicules professionnels, statistiques et membres d'équipe nécessite un abonnement <strong className="text-[#D4AF37]">Compte Pro (10 000 FCFA/mois)</strong> ou Entreprise.
          </p>
          <button
            onClick={() => setShowPaywall(true)}
            className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-[#E6C75A] transition-all"
          >
            <Sparkles className="w-4 h-4" />
            <span>Découvrir le Compte Pro</span>
          </button>
        </div>

        <PaywallModal
          isOpen={showPaywall}
          onClose={() => setShowPaywall(false)}
          requiredPlan="PRO"
          featureName="l'Espace Pro & Flottes"
          onOpenPlans={onOpenPlans}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl mx-auto pb-28 space-y-4 animate-in fade-in duration-200">
      {onBack && (
        <div className="flex items-center gap-2 pb-2">
          <AndroidBackButton onClick={onBack} label="Quitter l'Espace Pro" />
        </div>
      )}
      
      {/* Header */}
      <div className="p-4 rounded-3xl bg-gradient-to-r from-[#1F190B] via-[#0E0E0E] to-[#1A1A1A] light:from-[#F5F5F5] light:to-white border border-[#D4AF37]/50 shadow-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif font-black text-base text-white light:text-gray-900">AfriSOS Pro</h1>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                {businessAccount?.companyName ? 'Actif' : 'Configuration'}
              </span>
            </div>
            <p className="text-[11px] text-gray-400 light:text-gray-600">
              {businessAccount ? businessAccount.companyName : 'Espace Entreprise & Flottes'}
            </p>
          </div>
        </div>

        {!businessAccount && (
          <button
            onClick={() => setShowCreateAccountModal(true)}
            className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black font-bold text-xs flex items-center gap-1.5 shadow"
          >
            <Plus className="w-4 h-4" /> Configurer
          </button>
        )}
      </div>

      {/* If no business account configured yet */}
      {!businessAccount ? (
        <div className="p-6 rounded-3xl bg-[#0A0A0A] light:bg-gray-50 border border-gray-800 light:border-gray-300 text-center space-y-4">
          <Building2 className="w-12 h-12 text-[#D4AF37] mx-auto opacity-80" />
          <h3 className="font-serif font-black text-sm text-white light:text-gray-900">
            Aucun espace professionnel configuré
          </h3>
          <p className="text-xs text-gray-400 light:text-gray-600 max-w-sm mx-auto">
            Créez votre profil d'entreprise pour commencer à gérer vos véhicules, chauffeurs et équipes de sécurité.
          </p>
          <button
            onClick={() => setShowCreateAccountModal(true)}
            className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs inline-flex items-center gap-2 shadow"
          >
            <Sparkles className="w-4 h-4" /> Créer mon entreprise Pro
          </button>
        </div>
      ) : (
        <>
          {/* Company Details Summary Card */}
          <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3">
            <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
              <span className="text-xs font-mono uppercase text-[#D4AF37] font-bold">Informations Entreprise</span>
              <span className="text-[10px] font-mono text-gray-400">{businessAccount.rccm}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-gray-500 block">Secteur</span>
                <span className="font-bold text-white light:text-gray-900">{businessAccount.sector}</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 block">Email Contact</span>
                <span className="font-bold text-white light:text-gray-900 truncate block">{businessAccount.contactEmail}</span>
              </div>
            </div>
          </div>

          {/* Stats Bar */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 text-center">
              <Car className="w-4 h-4 text-[#D4AF37] mx-auto mb-1" />
              <span className="text-lg font-black text-white light:text-gray-900">{vehicles.length}</span>
              <span className="text-[10px] text-gray-400 light:text-gray-600 block">Véhicules</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 text-center">
              <Users className="w-4 h-4 text-[#D4AF37] mx-auto mb-1" />
              <span className="text-lg font-black text-white light:text-gray-900">{members.length}</span>
              <span className="text-[10px] text-gray-400 light:text-gray-600 block">Membres</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 text-center">
              <Activity className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
              <span className="text-lg font-black text-emerald-400">100%</span>
              <span className="text-[10px] text-gray-400 light:text-gray-600 block">Opérationnel</span>
            </div>
          </div>

          {/* Vehicles Section */}
          {fleetSub.visible && (
            <div className={`p-4 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3 ${!fleetSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
              {!fleetSub.active && (
                <div className="p-3 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>La surveillance de flotte est temporairement suspendue.</span>
                </div>
              )}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-serif font-black text-xs uppercase tracking-wider text-white light:text-gray-900">
                  Flotte & Véhicules ({vehicles.length})
                </h3>
              </div>
              <button
                onClick={() => setShowAddVehicleModal(true)}
                className="px-2.5 py-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-xs flex items-center gap-1 hover:bg-[#D4AF37]/30 transition-all min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </div>

            <div className="space-y-2">
              {vehicles.map((veh) => (
                <div 
                  key={veh.id}
                  className="p-3 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37]">
                      <Car className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-white light:text-gray-900">{veh.name}</h4>
                      <p className="text-[10px] text-gray-400 font-mono">{veh.type} • {veh.registration || 'Sans plaque'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const newStatus = veh.status === 'ACTIF' ? 'INACTIF' : 'ACTIF';
                        updateVehicleStatus(veh.id, newStatus);
                        setVehicles(getStoredVehicles(businessAccount.id));
                      }}
                      className={`px-2 py-1 rounded-lg text-[9px] font-mono font-bold min-h-[36px] flex items-center ${
                        veh.status === 'ACTIF' 
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                          : 'bg-gray-800 text-gray-400 border border-gray-700'
                      }`}
                    >
                      {veh.status}
                    </button>
                    <button
                      onClick={() => {
                        deleteVehicle(veh.id);
                        setVehicles(getStoredVehicles(businessAccount.id));
                      }}
                      className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/25 transition-colors min-h-[36px] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          )}

          {/* Zone Alerts Section */}
          {zoneAlertsSub.visible && (
            <div className={`p-4 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3 ${!zoneAlertsSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
              {!zoneAlertsSub.active && (
                <div className="p-3 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>Les alertes de zones industrielles sont temporairement suspendues.</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#D4AF37]" />
                  <h3 className="font-serif font-black text-xs uppercase tracking-wider text-white light:text-gray-900">
                    Alertes de Zones & Géofencing Pro
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Actif
                </span>
              </div>
              <p className="text-xs text-gray-400 light:text-gray-600 leading-relaxed">
                Surveillance active des périmètres sensibles et zones industrielles (Abidjan Port, Zone 4, Yopougon ZI) pour votre flotte.
              </p>
            </div>
          )}

          {/* Members & Roles Section */}
          <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-white border border-gray-800 light:border-gray-200 shadow space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-serif font-black text-xs uppercase tracking-wider text-white light:text-gray-900">
                  Membres & Rôles ({members.length})
                </h3>
              </div>
              <button
                onClick={() => setShowInviteModal(true)}
                className="px-2.5 py-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-xs flex items-center gap-1 hover:bg-[#D4AF37]/30 transition-all"
              >
                <UserPlus className="w-3.5 h-3.5" /> Inviter
              </button>
            </div>

            <div className="space-y-2">
              {members.map((mem) => (
                <div 
                  key={mem.id}
                  className="p-3 rounded-xl bg-black/40 light:bg-gray-50 border border-gray-800 light:border-gray-200 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] font-bold text-xs flex items-center justify-center font-serif">
                      {mem.name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-white light:text-gray-900">{mem.name}</h4>
                      <p className="text-[10px] text-gray-400">{mem.email}</p>
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold ${
                    mem.role === 'OWNER' 
                      ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' 
                      : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  }`}>
                    {mem.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Create Account Modal */}
      {showCreateAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <form 
            onSubmit={handleCreateAccount}
            className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFDF7] text-white light:text-gray-900 border border-[#D4AF37] rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
              <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                <Building2 className="w-4 h-4" /> Configurer l'Entreprise Pro
              </h3>
              <button type="button" onClick={() => setShowCreateAccountModal(false)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Nom de l'entreprise ou activité</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Abidjan Transport Pro VTC"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Secteur d'activité</label>
                <select
                  value={sector}
                  onChange={(e) => setSector(e.target.value as SectorType)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="Transport">Transport</option>
                  <option value="VTC">VTC</option>
                  <option value="Taxi">Taxi</option>
                  <option value="Livraison">Livraison</option>
                  <option value="Logistique">Logistique</option>
                  <option value="Autre">Autre</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">RCCM / Identifiant Fiscal (Optionnel)</label>
                <input
                  type="text"
                  placeholder="RCCM-CI-2026-..."
                  value={rccm}
                  onChange={(e) => setRccm(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Email Professionnel</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs shadow hover:bg-[#E6C75A] transition-all"
            >
              Enregistrer & Activer
            </button>
          </form>
        </div>
      )}

      {/* Add Vehicle Modal */}
      {showAddVehicleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <form 
            onSubmit={handleAddVehicle}
            className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFDF7] text-white light:text-gray-900 border border-[#D4AF37] rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
              <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                <Car className="w-4 h-4" /> Ajouter un Véhicule
              </h3>
              <button type="button" onClick={() => setShowAddVehicleModal(false)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Nom / Numéro du véhicule</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: VTC VIP 05"
                  value={vehName}
                  onChange={(e) => setVehName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Type de véhicule</label>
                <select
                  value={vehType}
                  onChange={(e) => setVehType(e.target.value as VehicleType)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="Taxi">Taxi</option>
                  <option value="VTC">VTC</option>
                  <option value="Moto">Moto</option>
                  <option value="Voiture">Voiture</option>
                  <option value="Camion">Camion</option>
                  <option value="Livraison">Livraison</option>
                  <option value="Autre">Autre</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Immatriculation (Optionnel)</label>
                <input
                  type="text"
                  placeholder="CI-1234-AB"
                  value={vehReg}
                  onChange={(e) => setVehReg(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs shadow hover:bg-[#E6C75A] transition-all"
            >
              Ajouter à la flotte
            </button>
          </form>
        </div>
      )}

      {/* Invite Member Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <form 
            onSubmit={handleInviteMember}
            className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFDF7] text-white light:text-gray-900 border border-[#D4AF37] rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
              <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" /> Inviter un Membre
              </h3>
              <button type="button" onClick={() => setShowInviteModal(false)} className="text-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Nom du membre</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Kouassi Jean"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Email / Identifiant</label>
                <input
                  type="email"
                  required
                  placeholder="jean@transport.ci"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Rôle</label>
                <select
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as 'ADMIN' | 'MEMBER')}
                  className="w-full p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-white light:text-gray-900 focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="ADMIN">Administrateur Opérationnel</option>
                  <option value="MEMBER">Membre / Chauffeur</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs shadow hover:bg-[#E6C75A] transition-all"
            >
              Envoyer l'invitation
            </button>
          </form>
        </div>
      )}

    </div>
  );
};
