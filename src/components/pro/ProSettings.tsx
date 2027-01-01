import React, { useState } from 'react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { getSectorVocab, sectorChoices, displaySector } from '../../shared/businessSectors';
import { SectorMultiPicker } from './SectorMultiPicker';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { 
  Building2, Crown, Users, ShieldCheck, Download, 
  Edit3, Save, AlertTriangle,
  ShieldAlert, Clock, CheckCircle2, LayoutGrid, LogOut, Trash2, X
} from 'lucide-react';
import { BusinessAccount, BusinessMember, MemberRole } from '../../types';
import { 
  updateBusinessFirestore, 
  setTeamMuteFirestore,
  changeMemberRoleFirestore, 
  deleteBusinessMemberFirestore,
  deleteBusinessFirestore, 
  leaveBusinessFirestore,
  getMaxMembersLimit,
  getMaxVehiclesLimit,
  getMaxFleetsLimit
} from '../../services/proBusinessService';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { useAuth } from '../../context/AuthContext';
import { ProSimulationService } from '../../utils/proSimulation';
import { ProButton, ProTrashButton } from './ProButton';
import { getStoredPreferences, savePreferences } from '../../utils/storage';
import { PRO_TEXT_SCALE_OPTIONS, normalizeProTextScale } from '../../config/proTextScale';

interface ProSettingsProps {
  business: BusinessAccount;
  members: BusinessMember[];
  vehiclesCount: number;
  fleetsCount: number;
  onBack: () => void;
  onRefresh: () => void;
  onOpenPlans: () => void;
  onRequestVerification?: () => void;
  onExportCSV: () => void;
  isSimulated?: boolean;
  isGuestView?: boolean;
}

export const ProSettings: React.FC<ProSettingsProps> = ({
  business,
  members,
  vehiclesCount,
  fleetsCount,
  onBack,
  onRefresh,
  onOpenPlans,
  onRequestVerification,
  onExportCSV,
  isSimulated = false,
  isGuestView = false
}) => {
  const { planId, userPlan } = useEffectivePlan();
  const { firebaseUser } = useAuth();
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Edit states
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editName, setEditName] = useState(business.companyName);
  const { isModuleVisible } = useModuleRegistry();
  const [textScale, setTextScale] = useState(() => normalizeProTextScale(getStoredPreferences().proTextScale));
  const sectorsOpen = isModuleVisible('business_sectors');
  const [editSector, setEditSector] = useState(business.sector);
  const [muteTeam, setMuteTeam] = useState<boolean>(() => !!(members.find(m => m.userId === firebaseUser?.uid || m.id === firebaseUser?.uid) as any)?.muteTeamMessages);
  const [editSectorLabel, setEditSectorLabel] = useState(business.sectorLabel || '');
  const [editExtraSectors, setEditExtraSectors] = useState<string[]>(business.extraSectors || []);
  const [editDescription, setEditDescription] = useState(business.description || '');
  const [editRccm, setEditRccm] = useState(business.rccm || '');

  // Role names mapping
  const ROLE_LABELS: Record<MemberRole, string> = {
    OWNER: 'Propriétaire',
    ADMIN: 'Administrateur',
    FIELD_ORGANIZER: 'Organisateur de terrain',
    MEMBER: 'Agent',
    LECTEUR: 'Lecteur'
  };

  const effectiveUserId = isGuestView ? 'mem_1' : firebaseUser?.uid;
  const currentUserMember = members.find(m => m.userId === effectiveUserId || m.id === effectiveUserId);
  const isOwner = currentUserMember?.role === 'OWNER' && !isGuestView;
  const isAdmin = (isOwner || currentUserMember?.role === 'ADMIN') && !isGuestView;

  const handleUpdateInfo = async () => {
    if (!isAdmin) return;
    setIsUpdating(true);
    setError(null);
    try {
      await updateBusinessFirestore(business.id, {
        companyName: editName,
        sector: editSector as any,
        extraSectors: (business.accountType === 'CHAUFFEUR' ? [] : editExtraSectors.filter((x) => x !== editSector)) as any,
        sectorLabel: editSectorLabel,
        description: editDescription,
        rccm: editRccm
      });
      setIsEditingInfo(false);
      onRefresh();
    } catch {
      setError("Erreur lors de la mise à jour des informations.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleChangeRole = async (memberId: string, newRole: MemberRole) => {
    if (!isOwner) return;
    setIsUpdating(true);
    try {
      await changeMemberRoleFirestore(business.id, memberId, newRole);
      onRefresh();
    } catch {
      setError("Erreur lors du changement de rôle.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleLeaveTeam = async () => {
    if (isOwner) {
      alert("Le propriétaire ne peut pas quitter. Transférez la propriété ou supprimez l'équipe.");
      return;
    }
    const confirmText = isGuestView 
      ? "Souhaitez-vous quitter cette équipe simulée ?" 
      : "Voulez-vous vraiment quitter cette équipe ? Vous perdrez l'accès aux ressources partagées.";
    if (window.confirm(confirmText)) {
      setIsUpdating(true);
      try {
        if (isSimulated) {
          ProSimulationService.setSimulationState(1);
          onBack();
        } else {
          await leaveBusinessFirestore(business.id);
          window.location.reload(); 
        }
      } catch {
        setError("Erreur lors du départ.");
      } finally {
        setIsUpdating(false);
      }
    }
  };

  const handleDeleteTeam = async () => {
    if (!isOwner) return;
    const confirmName = window.prompt(`ATTENTION : Cette action supprimera TOUTES les données (véhicules, flottes, membres).\n\nSaisissez le nom exact de l'équipe "${business.companyName}" pour confirmer :`);
    
    if (confirmName === business.companyName) {
      setIsUpdating(true);
      try {
        if (isSimulated) {
          ProSimulationService.setSimulationState(1);
          onBack();
        } else {
          await deleteBusinessFirestore(business.id, confirmName);
          window.location.reload();
        }
      } catch (err: any) {
        setError(err?.message || "Erreur lors de la suppression.");
      } finally {
        setIsUpdating(false);
      }
    } else if (confirmName !== null) {
      alert("Le nom saisi ne correspond pas.");
    }
  };

  const maxMembers = getMaxMembersLimit(planId);
  const maxVehicles = getMaxVehiclesLimit(planId);
  const maxFleets = getMaxFleetsLimit(planId);

  return (
    <div className="space-y-4 text-[#171513] dark:text-white animate-in fade-in duration-200">
      {/* Settings Navigation Bar */}
      <div className="flex items-center justify-between gap-[8px] pb-[8px] border-b border-gray-100 dark:border-gray-800">
        <AndroidBackButton onClick={onBack} label="Retour au tableau de bord" keepOnDesktop />
        <h2 className="text-[14px] leading-[18px] font-bold text-[#171513] dark:text-white truncate">Paramètres de l'équipe</h2>
      </div>

      {/* Taille du texte de l'Espace Pro : choix personnel, chacun voit à sa manière */}
      <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 space-y-2" data-testid="pro-text-scale">
        <span className="text-xs font-bold text-[#171513] dark:text-white block">Taille du texte de l'Espace Pro</span>
        <div className="grid grid-cols-3 gap-2">
          {PRO_TEXT_SCALE_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              data-testid={`pro-text-scale-${o.id}`}
              onClick={() => { savePreferences({ proTextScale: o.id }); setTextScale(o.id); }}
              className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                textScale === o.id
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#171513] dark:text-white'
                  : 'bg-white dark:bg-[#0A0D14] border-gray-200 dark:border-gray-700 text-[#57524D] dark:text-gray-300'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {isModuleVisible('pro_team_notifications') && !isGuestView && currentUserMember && (
        <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 cursor-pointer">
          <span className="text-xs font-bold text-[#171513] dark:text-white">Recevoir les messages de l'équipe</span>
          <input
            type="checkbox"
            className="accent-[#D4AF37] w-5 h-5"
            checked={!muteTeam}
            onChange={async (e) => {
              const wantMuted = !e.target.checked;
              setMuteTeam(wantMuted);
              try { await setTeamMuteFirestore(business.id, wantMuted); } catch { setMuteTeam(!wantMuted); setError("Impossible de changer ce réglage pour le moment."); }
            }}
          />
        </label>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-100 dark:bg-red-950/60 border border-red-500/40 text-red-800 dark:text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Informations Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-[#8A6A12] dark:text-[#D4AF37]">
            <Building2 className="w-5 h-5" />
            <h3 className="text-sm font-bold uppercase">1. Informations</h3>
          </div>
          {isAdmin && !isEditingInfo && (
            <button 
              onClick={() => setIsEditingInfo(true)} 
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-gray-50 dark:bg-white/5 text-[#57524D] dark:text-[#CBD5E1] hover:text-[#8A6A12] dark:hover:text-[#D4AF37] transition-all flex items-center justify-center cursor-pointer"
              aria-label="Modifier les informations"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}
        </div>

        {isEditingInfo ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-black uppercase text-[#57524D] dark:text-[#CBD5E1] px-1">Nom de l'équipe</label>
              <input 
                value={editName} 
                onChange={e => setEditName(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm focus:border-[#D4AF37] outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black uppercase text-[#57524D] dark:text-[#CBD5E1] px-1">Secteur d'activité</label>
              <select 
                value={editSector} 
                onChange={e => setEditSector(e.target.value as any)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm focus:border-[#D4AF37] outline-none cursor-pointer"
              >
                {sectorChoices(sectorsOpen, business.sector).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              {business.accountType !== 'CHAUFFEUR' ? (
                <SectorMultiPicker
                  options={[...sectorChoices(sectorsOpen, business.sector), ...(business.extraSectors || []).filter((x) => !sectorChoices(sectorsOpen, business.sector).some((o) => o.value === x)).map((x) => ({ value: x, label: getSectorVocab(x).label }))]}
                  primary={editSector}
                  extras={editExtraSectors}
                  onExtrasChange={setEditExtraSectors}
                  sectorLabel={editSectorLabel}
                  onSectorLabelChange={setEditSectorLabel}
                  labelStatus={business.sectorLabelStatus}
                />
              ) : editSector === 'Autre' && (
                <input
                  value={editSectorLabel}
                  onChange={e => setEditSectorLabel(e.target.value.slice(0, 40))}
                  maxLength={40}
                  placeholder="Écris le nom de ton secteur (ex: Pharmacie)"
                  className="w-full min-h-[48px] px-4 mt-2 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm focus:border-[#D4AF37] outline-none"
                />
              )}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black uppercase text-[#57524D] dark:text-[#CBD5E1] px-1">Description (optionnelle)</label>
              <textarea 
                value={editDescription} 
                onChange={e => setEditDescription(e.target.value)}
                placeholder="Décrivez votre activité..."
                className="w-full p-4 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm focus:border-[#D4AF37] outline-none h-24 resize-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black uppercase text-[#57524D] dark:text-[#CBD5E1] px-1">RCCM (optionnel)</label>
              <input 
                value={editRccm} 
                onChange={e => setEditRccm(e.target.value)}
                placeholder="RCCM-CI-..."
                className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm focus:border-[#D4AF37] outline-none font-mono uppercase"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <ProButton variant="secondary" onClick={() => setIsEditingInfo(false)} className="flex-1">
                Annuler
              </ProButton>
              <ProButton variant="primary" onClick={handleUpdateInfo} isLoading={isUpdating} leftIcon={<Save className="w-4 h-4" />} className="flex-1">
                Sauvegarder
              </ProButton>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-sm text-[#171513] dark:text-white truncate">{business.companyName}</h4>
                <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37] font-bold uppercase">{displaySector(business.sector, business.sectorLabel)}</p>
              </div>
            </div>
            {business.description && (
              <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] leading-relaxed italic">"{business.description}"</p>
            )}
            <div className="flex justify-between items-center text-xs pt-2 border-t border-gray-100 dark:border-gray-800">
              <span className="text-[#57524D] dark:text-[#CBD5E1] font-bold uppercase text-xs">RCCM</span>
              <span className="font-mono text-[#171513] dark:text-white">{business.rccm || 'Non renseigné'}</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Abonnement Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-[#8A6A12] dark:text-[#D4AF37]">
            <Crown className="w-5 h-5" />
            <h3 className="text-sm font-bold uppercase">2. Abonnement</h3>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 uppercase">
            {planId === 'FREE' ? 'Découverte' : planId}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Membres', val: members.length, max: maxMembers },
            { label: getSectorVocab(business.sector).limitsLabel, val: vehiclesCount, max: maxVehicles },
            { label: 'Flottes', val: fleetsCount, max: maxFleets }
          ].map(stat => (
            <div key={stat.label} className="p-2.5 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 text-center">
              <span className="block text-xs font-bold text-[#57524D] dark:text-[#CBD5E1] uppercase">{stat.label}</span>
              <div className="flex items-baseline justify-center gap-1 mt-0.5">
                <span className="text-sm font-black text-[#171513] dark:text-white">{stat.val}</span>
                <span className="text-xs text-[#57524D] dark:text-[#CBD5E1]">/ {stat.max}</span>
              </div>
              <div className="w-full h-1 bg-gray-200 dark:bg-gray-800 rounded-full mt-2 overflow-hidden">
                <div className="h-full bg-[#D4AF37] rounded-full" style={{ width: `${Math.min(100, (stat.val / stat.max) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>

        {planId !== 'FREE' && userPlan.expiresAt && (
          <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-500/20 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300">
              <Clock className="w-4 h-4" />
              <span className="font-bold">Date d'expiration :</span>
            </div>
            <span className="font-mono font-bold text-blue-900 dark:text-blue-200">{new Date(userPlan.expiresAt).toLocaleDateString()}</span>
          </div>
        )}

        <ProButton variant="secondary" onClick={onOpenPlans} className="w-full">
          Changer de forfait
        </ProButton>
      </div>

      {/* 3. Membres et Rôles Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 text-[#8A6A12] dark:text-[#D4AF37]">
          <Users className="w-5 h-5" />
          <h3 className="text-sm font-bold uppercase">3. Membres et rôles</h3>
        </div>

        <div className="space-y-3">
          {members.map(m => (
            <div key={m.id} className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#171513] dark:text-white truncate">{m.name}</p>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] truncate font-mono">{m.email}</p>
                </div>
                <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 shrink-0">
                  {ROLE_LABELS[m.role]}
                </span>
              </div>
              
              {isOwner && m.userId !== effectiveUserId && m.id !== effectiveUserId && (
                <div className="flex items-center gap-2 pt-1">
                  <select 
                    value={m.role}
                    onChange={(e) => handleChangeRole(m.id, e.target.value as MemberRole)}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#0A0D14] border border-gray-200 dark:border-gray-700 text-xs outline-none cursor-pointer"
                  >
                    <option value="ADMIN">Administrateur</option>
                    <option value="FIELD_ORGANIZER">Organisateur de terrain</option>
                    <option value="MEMBER">Agent</option>
                    <option value="LECTEUR">Lecteur (lecture seule)</option>
                  </select>
                  <ProTrashButton onClick={async () => {
                    if (window.confirm(`Retirer ${m.name} ?`)) {
                      setIsUpdating(true);
                      try {
                        if (!isSimulated) {
                          await deleteBusinessMemberFirestore(business.id, m.id);
                        }
                        onRefresh();
                      } catch {
                        setError("Erreur lors du retrait du membre.");
                      } finally {
                        setIsUpdating(false);
                      }
                    }
                  }} />
                </div>
              )}

              {isAdmin && !isOwner && m.role !== 'OWNER' && m.role !== 'ADMIN' && (
                <ProButton 
                  variant="dangerOutline" 
                  onClick={async () => {
                    if (window.confirm(`Retirer ${m.name} ?`)) {
                      setIsUpdating(true);
                      try {
                        if (!isSimulated) {
                          await deleteBusinessMemberFirestore(business.id, m.id);
                        }
                        onRefresh();
                      } catch {
                        setError("Erreur lors du retrait du membre.");
                      } finally {
                        setIsUpdating(false);
                      }
                    }
                  }} 
                  className="w-full min-h-[44px]"
                >
                  Retirer de l'équipe
                </ProButton>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 4. Vérification Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 text-[#8A6A12] dark:text-[#D4AF37]">
          <ShieldCheck className="w-5 h-5" />
          <h3 className="text-sm font-bold uppercase">4. Vérification de l'équipe</h3>
        </div>
        
        <div className="p-4 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {business.verificationStatus === 'verified' ? (
              <>
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="text-xs font-bold text-[#171513] dark:text-white">Équipe Vérifiée</p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Badge officiel actif</p>
                </div>
              </>
            ) : business.verificationStatus === 'pending' ? (
              <>
                <Clock className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                <div>
                  <p className="text-xs font-bold text-[#171513] dark:text-white">En cours d'examen</p>
                  <p className="text-xs text-blue-700 dark:text-blue-300">Validation en cours...</p>
                </div>
              </>
            ) : (
              <>
                <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="text-xs font-bold text-[#171513] dark:text-white">Équipe non vérifiée</p>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">Demandez la certification</p>
                </div>
              </>
            )}
          </div>
          
          {business.verificationStatus !== 'verified' && business.verificationStatus !== 'pending' && isAdmin && onRequestVerification && (
            <ProButton variant="primary" onClick={onRequestVerification} className="min-h-[44px] text-xs px-3">
              Demander
            </ProButton>
          )}
        </div>
      </div>

      {/* 5. Données Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 text-[#8A6A12] dark:text-[#D4AF37]">
          <LayoutGrid className="w-5 h-5" />
          <h3 className="text-sm font-bold uppercase">5. Données</h3>
        </div>
        <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] leading-relaxed">
          Exportez l'intégralité de vos flottes, véhicules et membres pour vos sauvegardes et rapports internes.
        </p>
        <ProButton 
          variant="secondary"
          onClick={onExportCSV} 
          disabled={planId !== 'ENTERPRISE'}
          leftIcon={<Download className="w-4 h-4" />}
          className="w-full"
        >
          <span>Exporter (CSV) {planId !== 'ENTERPRISE' ? '— Palier Ultra requis' : ''}</span>
        </ProButton>
      </div>

      {/* 6. ZONE SENSIBLE (Carte rouge discrète en bas) */}
      <div className="p-5 rounded-3xl bg-red-50 dark:bg-red-950/20 border border-red-500/30 space-y-5">
        <div className="flex items-center gap-2.5 text-red-700 dark:text-red-400">
          <ShieldAlert className="w-5 h-5" />
          <h3 className="text-sm font-bold uppercase tracking-wider">6. Zone sensible</h3>
        </div>

        {!isOwner ? (
          <div className="space-y-3">
            <div>
              <h4 className="text-xs font-bold text-red-800 dark:text-red-300">Quitter l'équipe</h4>
              <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] mt-1">
                Vous perdrez l'accès au tableau de bord. Vos données personnelles ne sont pas supprimées.
              </p>
            </div>
            <ProButton variant="danger" onClick={handleLeaveTeam} className="w-full" leftIcon={<LogOut className="w-4 h-4" />}>
              Quitter l'équipe
            </ProButton>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-2xl bg-white dark:bg-[#0A0D14] border border-red-500/20">
              <p className="text-xs text-red-700 dark:text-red-400 font-bold uppercase">Vous êtes le propriétaire</p>
              <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] mt-1">Transférez la propriété ou supprimez l'équipe.</p>
            </div>

            <div className="space-y-3 pt-2 border-t border-red-500/20">
              <div>
                <h4 className="text-xs font-bold text-red-800 dark:text-red-300 uppercase">Supprimer l'équipe</h4>
                <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] mt-1 leading-relaxed">
                  Suppression irréversible de l'équipe et de toutes ses données :
                </p>
                <ul className="mt-2 space-y-1 text-xs text-[#57524D] dark:text-[#CBD5E1]">
                  <li className="flex items-center gap-2"><X className="w-3.5 h-3.5 text-red-500" /> {members.length} membre(s) révoqués</li>
                  <li className="flex items-center gap-2"><X className="w-3.5 h-3.5 text-red-500" /> {vehiclesCount} véhicule(s) supprimés</li>
                  <li className="flex items-center gap-2"><X className="w-3.5 h-3.5 text-red-500" /> {fleetsCount} flotte(s) dissoutes</li>
                </ul>
              </div>
              <ProButton variant="danger" onClick={handleDeleteTeam} className="w-full" leftIcon={<Trash2 className="w-4 h-4" />}>
                Supprimer définitivement l'équipe
              </ProButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
