import React, { useState } from 'react';
import { 
  Building2, Car, Users, X, Sparkles, AlertTriangle, ShieldCheck, 
  Trash2, Plus, Mail, Shield, CheckCircle2, RefreshCw 
} from 'lucide-react';
import { SectorType, VehicleType, MemberRole, Vehicle, BusinessMember, SubscriptionPlanId } from '../../types';
import { ProButton } from './ProButton';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { getSectorVocab, sectorCards, sectorChoices } from '../../shared/businessSectors';
import { SectorMultiPicker } from './SectorMultiPicker';

// ==========================================
// 1. CREATE BUSINESS MODAL
// ==========================================
interface CreateBusinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (companyName: string, sector: SectorType, contactEmail: string, rccm?: string, sectorLabel?: string, accountType?: 'CHAUFFEUR' | 'ENTREPRISE', extraSectors?: SectorType[]) => Promise<void>;
  initialData?: {
    companyName: string;
    sector: SectorType;
    sectorLabel?: string;
    contactEmail: string;
    rccm?: string;
  };
}

export const CreateBusinessModal: React.FC<CreateBusinessModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialData
}) => {
  const { isModuleVisible } = useModuleRegistry();
  const sectorsOpen = isModuleVisible('business_sectors');
  const [companyName, setCompanyName] = React.useState(initialData?.companyName || '');
  const [sector, setSector] = React.useState<SectorType>(initialData?.sector || 'Transport');
  const [contactEmail, setContactEmail] = React.useState(initialData?.contactEmail || '');
  const [rccm, setRccm] = React.useState(initialData?.rccm || '');
  const [sectorLabel, setSectorLabel] = React.useState(initialData?.sectorLabel || '');
  const [extraSectors, setExtraSectors] = React.useState<SectorType[]>([]);
  const [error, setError] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [accountType, setAccountType] = React.useState<'CHAUFFEUR' | 'ENTREPRISE'>('ENTREPRISE');
  const isChauffeur = accountType === 'CHAUFFEUR' && !initialData;

  React.useEffect(() => {
    if (isOpen && initialData) {
      setCompanyName(initialData.companyName);
      setSector(initialData.sector);
      setContactEmail(initialData.contactEmail);
      setRccm(initialData.rccm || '');
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      setError(isChauffeur ? "Veuillez saisir votre nom." : "Veuillez saisir le nom de votre entreprise.");
      return;
    }
    if (!contactEmail.trim() || !contactEmail.includes('@')) {
      setError("Veuillez saisir une adresse email de contact valide.");
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      const extras = isChauffeur ? [] : extraSectors.filter((x) => x !== sector);
      const needLabel = sector === 'Autre' || extras.includes('Autre' as SectorType);
      await onSubmit(companyName, sector, contactEmail, isChauffeur ? undefined : rccm, needLabel ? sectorLabel.trim() : undefined, isChauffeur ? 'CHAUFFEUR' : 'ENTREPRISE', extras);
      onClose();
    } catch (err) {
      setError("Une erreur est survenue lors de la création du compte pro.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#0D1527] border border-[#D4AF37]/30 rounded-3xl p-6 space-y-6 text-[#171513] dark:text-white shadow-2xl overflow-y-auto max-h-[90vh]">
        <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5 text-[#B8860B] dark:text-[#D4AF37]">
            <Building2 className="w-5 h-5" />
            <h3 className="font-serif font-black text-sm uppercase">Configuration Pro</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-gray-50 dark:bg-white/5 text-gray-400 hover:text-red-500 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!initialData && (
            <div role="radiogroup" aria-label="Je suis" className="grid grid-cols-2 gap-2" data-testid="account-type-choice">
              {([
                { v: 'CHAUFFEUR', emoji: '🚗', title: 'Chauffeur indépendant', hint: 'Je travaille seul' },
                { v: 'ENTREPRISE', emoji: '🏢', title: 'Entreprise', hint: 'J’ai une équipe' }
              ] as const).map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={accountType === o.v}
                  data-testid={`account-type-${o.v}`}
                  onClick={() => { setAccountType(o.v); if (o.v === 'CHAUFFEUR' && !['Taxi', 'VTC', 'Livraison', 'Transport'].includes(sector)) setSector('VTC' as SectorType); }}
                  className={`p-3 rounded-2xl border text-left min-h-[64px] cursor-pointer ${accountType === o.v ? 'border-2 border-[#D4AF37] bg-white dark:bg-[#0B1020]' : 'border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#070B14]'}`}
                >
                  <span className="text-xl" aria-hidden="true">{o.emoji}</span>
                  <span className="block text-xs font-bold text-[#171513] dark:text-white">{o.title}</span>
                  <span className="block text-xs text-[#57524D] dark:text-[#CBD5E1]">{o.hint}</span>
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">Choisis ton secteur</label>
            <div role="radiogroup" aria-label="Choisis ton secteur" className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto p-1 rounded-2xl border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-[#070B14]">
              {sectorCards(sectorsOpen, initialData?.sector).filter((o) => !isChauffeur || ['Taxi', 'VTC', 'Livraison', 'Transport'].includes(o.value)).map((o) => {
                const on = sector === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSector(o.value as SectorType)}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer min-h-[64px] transition-all ${on ? 'bg-white dark:bg-[#0B1020] border-2 shadow-sm' : 'bg-transparent border-gray-200 dark:border-gray-800'}`}
                    style={on ? { borderColor: o.accent } : undefined}
                  >
                    <span className="text-xl" aria-hidden="true">{o.emoji}</span>
                    <span className="block text-xs font-bold leading-tight text-[#171513] dark:text-white">{o.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 px-1">{getSectorVocab(sector).tagline}</p>
            {!isChauffeur && !initialData && (
              <SectorMultiPicker
                options={sectorChoices(sectorsOpen, null)}
                primary={sector}
                extras={extraSectors}
                onExtrasChange={setExtraSectors}
                sectorLabel={sectorLabel}
                onSectorLabelChange={setSectorLabel}
              />
            )}
            {(isChauffeur || initialData) && sector === 'Autre' && (
              <input
                type="text"
                value={sectorLabel}
                onChange={(e) => setSectorLabel(e.target.value.slice(0, 40))}
                maxLength={40}
                placeholder="Écris le nom de ton secteur (ex: Pharmacie)"
                aria-label="Nom de ton secteur"
                className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] outline-none text-sm"
              />
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">{isChauffeur ? 'Votre nom *' : "Nom de l'entreprise *"}</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder={isChauffeur ? "Ex: Kouassi Yao" : "Ex: Ivoire Transports & Logistics"}
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] outline-none transition-all text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">Email professionnel *</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="contact_at_entreprise.ci"
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] outline-none text-sm"
            />
          </div>

          {!isChauffeur && (<div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">RCCM (Optionnel)</label>
            <input
              type="text"
              value={rccm}
              onChange={(e) => setRccm(e.target.value)}
              placeholder="RCCM-CI-2026-B-12345"
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] outline-none font-mono text-sm uppercase"
            />
          </div>)}

          <div className="pt-4 flex gap-3">
            <ProButton variant="secondary" onClick={onClose} className="flex-1">
              Annuler
            </ProButton>
            <ProButton
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              leftIcon={<Sparkles className="w-4 h-4" />}
              className="flex-1 shadow-lg shadow-[#D4AF37]/20"
            >
              Créer l'Espace
            </ProButton>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 2. REQUEST VERIFICATION MODAL
// ==========================================
interface RequestVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRccm?: string;
  onSubmit: (rccm: string) => Promise<void>;
}

export const RequestVerificationModal: React.FC<RequestVerificationModalProps> = ({
  isOpen,
  onClose,
  currentRccm = '',
  onSubmit
}) => {
  const [rccm, setRccm] = useState(currentRccm);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rccm.trim()) {
      setError("Veuillez renseigner votre numéro RCCM officiel pour la vérification.");
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit(rccm.trim());
      onClose();
    } catch (err) {
      setError("Échec de l'envoi de la demande de vérification.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#0D1527] border border-[#D4AF37]/30 rounded-3xl p-6 space-y-5 text-[#171513] dark:text-white shadow-2xl">
        <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5 text-[#B8860B] dark:text-[#D4AF37]">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="font-serif font-black text-sm uppercase">Vérification Officielle</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-gray-50 dark:bg-white/5 text-gray-400 hover:text-red-500 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed italic">
          La vérification certifiée AfriSOS améliore la crédibilité de votre équipe et débloque les rapports d'incidents prioritaires.
        </p>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">Numéro RCCM officiel *</label>
            <input
              type="text"
              value={rccm}
              onChange={(e) => setRccm(e.target.value)}
              placeholder="Ex: CI-ABJ-01-2026-B12-12345"
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] outline-none font-mono text-sm uppercase"
            />
          </div>

          <div className="pt-2 flex gap-3">
            <ProButton variant="secondary" onClick={onClose} className="flex-1">
              Annuler
            </ProButton>
            <ProButton
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              className="flex-1"
            >
              Soumettre
            </ProButton>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 3. ADD VEHICLE MODAL
// ==========================================
interface AddVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (name: string, type: VehicleType, registration?: string) => Promise<void>;
  sector?: string | null;
}

export const AddVehicleModal: React.FC<AddVehicleModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  sector
}) => {
  const vocab = getSectorVocab(sector);
  const [name, setName] = useState('');
  const [type, setType] = useState<VehicleType>(vocab.defaultType as VehicleType);
  const [registration, setRegistration] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(vocab.unitSingular === 'véhicule' ? "Veuillez saisir un nom ou un identifiant pour le véhicule/camion." : `Veuillez saisir un nom ou un identifiant (${vocab.unitSingular}).`);
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit(name.trim(), type, registration.trim() || undefined);
      setName('');
      setRegistration('');
      onClose();
    } catch (err) {
      setError(vocab.unitSingular === 'véhicule' ? "Une erreur est survenue lors de l'ajout du véhicule." : `Une erreur est survenue lors de l'ajout (${vocab.unitSingular}).`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/40 rounded-t-3xl sm:rounded-3xl p-6 space-y-6 text-[#171513] dark:text-white shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5 text-[#B8860B] dark:text-[#D4AF37]">
            <div className="p-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30">
              <Car className="w-5 h-5" />
            </div>
            <h3 className="font-serif font-black text-sm uppercase">{vocab.addUnit}</h3>
          </div>
          <button 
            onClick={onClose} 
            className="p-2.5 rounded-xl bg-gray-50 dark:bg-white/5 text-gray-400 hover:text-red-500 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">{vocab.idLabel}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={vocab.idPlaceholder}
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#05070D] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] text-sm outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">{vocab.typeLabel}</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as VehicleType)}
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#05070D] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] text-sm outline-none cursor-pointer"
            >
              {vocab.typeOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-black uppercase text-gray-400 px-1">Immatriculation</label>
            <input
              type="text"
              value={registration}
              onChange={(e) => setRegistration(e.target.value)}
              placeholder="Ex: CI-4892-GH"
              className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#05070D] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] font-mono text-sm outline-none uppercase"
            />
          </div>

          <div className="pt-3 flex flex-col sm:flex-row gap-3">
            <ProButton variant="secondary" onClick={onClose} className="flex-1 order-2 sm:order-1">
              Annuler
            </ProButton>
            <ProButton
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              leftIcon={<Plus className="w-4 h-4" />}
              className="flex-1 order-1 sm:order-2"
            >
              Enregistrer
            </ProButton>
          </div>
        </form>
      </div>
    </div>
  );
};


// ==========================================
// 4. INVITE MEMBER MODAL
// ==========================================
interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  maxMembers: number;
  currentCount: number;
  currentPlanId: SubscriptionPlanId;
  onOpenPlans: () => void;
  onSubmit: (name: string, emailOrPhone: string, role: MemberRole) => Promise<void>;
}

export const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
  isOpen,
  onClose,
  maxMembers,
  currentCount,
  currentPlanId,
  onOpenPlans,
  onSubmit
}) => {
  const [name, setName] = useState('');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [role, setRole] = useState<MemberRole>('MEMBER');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const isLimitReached = currentCount >= maxMembers;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLimitReached) {
      setError(`Limite atteinte (${currentCount} / ${maxMembers}).`);
      return;
    }
    if (!name.trim()) {
      setError("Veuillez saisir le nom du membre.");
      return;
    }
    if (!emailOrPhone.trim()) {
      setError("Veuillez saisir un email ou un numéro de téléphone.");
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit(name.trim(), emailOrPhone.trim(), role);
      setName('');
      setEmailOrPhone('');
      onClose();
    } catch (err: any) {
      setError(err?.message || "Erreur lors de l'envoi de l'invitation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#0D1527] border border-amber-500/30 rounded-3xl p-6 space-y-6 text-[#171513] dark:text-white shadow-2xl">
        <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5 text-[#B8860B] dark:text-[#D4AF37]">
            <Users className="w-5 h-5" />
            <h3 className="font-serif font-black text-sm uppercase">Inviter un membre</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-gray-50 dark:bg-white/5 text-gray-400 hover:text-red-500 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLimitReached ? (
          <div className="p-5 rounded-2xl bg-purple-500/5 border border-purple-500/20 text-purple-950 dark:text-purple-200 text-xs space-y-4">
            <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <strong className="font-black uppercase tracking-wider">Limite atteinte</strong>
            </div>
            <p className="leading-relaxed font-medium">
              Votre forfait <strong>{currentPlanId}</strong> est limité à {maxMembers} membres. Débloquez plus de places avec l'offre <strong>Ultra</strong>.
            </p>
            <ProButton
              onClick={() => {
                onClose();
                onOpenPlans();
              }}
              variant="primary"
              leftIcon={<Sparkles className="w-4 h-4" />}
              className="w-full h-12 bg-purple-600 hover:bg-purple-500 text-white border-none shadow-lg"
            >
              Passer à Ultra
            </ProButton>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-black uppercase text-gray-400 px-1">Nom complet *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Kouamé Jean"
                className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-black uppercase text-gray-400 px-1">Email ou Téléphone *</label>
              <input
                type="text"
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
                placeholder="kouame_at_entreprise.ci"
                className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-black uppercase text-gray-400 px-1">Rôle</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as MemberRole)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] text-sm outline-none cursor-pointer"
              >
                <option value="MEMBER">Agent</option>
                <option value="LECTEUR">Lecteur (lecture seule)</option>
                <option value="FIELD_ORGANIZER">Chef de terrain</option>
                <option value="ADMIN">Administrateur</option>
              </select>
              <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] px-1" data-testid="role-help">
                {role === 'ADMIN' && "Gère l'équipe, les véhicules et les alertes."}
                {role === 'FIELD_ORGANIZER' && 'Suit les agents en service et prend en charge les alertes.'}
                {role === 'MEMBER' && 'Prend son service, partage sa position (avec son accord) et envoie des alertes.'}
                {role === 'LECTEUR' && 'Consulte seulement. Ne peut rien modifier ni être suivi.'}
              </p>
            </div>

            <div className="pt-2 flex gap-3">
              <ProButton variant="secondary" onClick={onClose} className="flex-1">
                Annuler
              </ProButton>
              <ProButton
                type="submit"
                variant="primary"
                isLoading={isSubmitting}
                leftIcon={<Mail className="w-4 h-4" />}
                className="flex-1"
              >
                Inviter
              </ProButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 5. CONFIRM DELETE DIALOG MODAL
// ==========================================
interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title,
  message,
  onClose,
  onConfirm
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      // Handled
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#0D1527] border border-red-500/20 rounded-3xl p-6 space-y-6 text-[#171513] dark:text-white shadow-2xl">
        <div className="flex items-center gap-3 text-red-500">
          <Trash2 className="w-6 h-6 shrink-0" />
          <h3 className="font-serif font-black text-sm uppercase">{title}</h3>
        </div>

        <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed font-medium">{message}</p>

        <div className="flex gap-3">
          <ProButton variant="secondary" onClick={onClose} className="flex-1 border-gray-200 dark:border-gray-800 text-gray-500">
            Annuler
          </ProButton>
          <ProButton
            onClick={handleConfirm}
            variant="danger"
            isLoading={isSubmitting}
            leftIcon={<Trash2 className="w-4 h-4" />}
            className="flex-1"
          >
            Supprimer
          </ProButton>
        </div>
      </div>
    </div>
  );
};
