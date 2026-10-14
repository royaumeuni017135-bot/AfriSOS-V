import React, { useState } from 'react';
import { 
  Building2, Car, Users, X, Sparkles, AlertTriangle, ShieldCheck, 
  Trash2, Plus, Mail, Shield, CheckCircle2, RefreshCw 
} from 'lucide-react';
import { SectorType, VehicleType, MemberRole, Vehicle, BusinessMember, SubscriptionPlanId } from '../../types';

// ==========================================
// 1. CREATE BUSINESS MODAL
// ==========================================
interface CreateBusinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (companyName: string, sector: SectorType, contactEmail: string, rccm?: string) => Promise<void>;
  initialData?: {
    companyName: string;
    sector: SectorType;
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
  const [companyName, setCompanyName] = React.useState(initialData?.companyName || '');
  const [sector, setSector] = React.useState<SectorType>(initialData?.sector || 'Transport');
  const [contactEmail, setContactEmail] = React.useState(initialData?.contactEmail || '');
  const [rccm, setRccm] = React.useState(initialData?.rccm || '');
  const [error, setError] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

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
      setError("Veuillez saisir le nom de votre entreprise.");
      return;
    }
    if (!contactEmail.trim() || !contactEmail.includes('@')) {
      setError("Veuillez saisir une adresse email de contact valide.");
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit(companyName, sector, contactEmail, rccm);
      onClose();
    } catch (err) {
      setError("Une erreur est survenue lors de la création du compte pro.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#0D1527] border border-amber-500/30 rounded-2xl p-5 space-y-4 text-white shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-gray-800">
          <div className="flex items-center gap-2 text-amber-400">
            <Building2 className="w-5 h-5" />
            <h3 className="font-serif font-black text-sm">Configurer mon Espace Pro & Ultra</h3>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block text-gray-300 font-bold mb-1">Nom de l'entreprise *</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex: Ivoire Transports & Logistics"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-gray-300 font-bold mb-1">Secteur d'activité</label>
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value as SectorType)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
            >
              <option value="Transport">Transport & Taxis</option>
              <option value="VTC">VTC & Chauffeurs VIP</option>
              <option value="Livraison">Livraison & Messagerie</option>
              <option value="Logistique">Logistique & Fret</option>
              <option value="Autre">Autre activité</option>
            </select>
          </div>

          <div>
            <label className="block text-gray-300 font-bold mb-1">Email de contact professionnel *</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="contact@entreprise.ci"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-gray-300 font-bold mb-1">Numéro RCCM (Optionnel)</label>
            <input
              type="text"
              value={rccm}
              onChange={(e) => setRccm(e.target.value)}
              placeholder="RCCM-CI-2026-B-12345"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none font-mono"
            />
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold text-xs"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow disabled:opacity-50"
            >
              {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Créer l'Espace</span>
            </button>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#0D1527] border border-amber-500/30 rounded-2xl p-5 space-y-4 text-white shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-gray-800">
          <div className="flex items-center gap-2 text-amber-400">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="font-serif font-black text-sm">Demander la vérification officielle</h3>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-gray-300 leading-relaxed">
          La vérification officielle vous confère le statut certifié AfriSOS, améliore la crédibilité de votre flotte et débloque les rapports d'incidents prioritaires.
        </p>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block text-gray-300 font-bold mb-1">Numéro RCCM officiel *</label>
            <input
              type="text"
              value={rccm}
              onChange={(e) => setRccm(e.target.value)}
              placeholder="Ex: CI-ABJ-01-2026-B12-12345"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none font-mono"
            />
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold text-xs"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow disabled:opacity-50"
            >
              {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>Soumettre mon dossier</span>
            </button>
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
}

export const AddVehicleModal: React.FC<AddVehicleModalProps> = ({
  isOpen,
  onClose,
  onSubmit
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<VehicleType>('Camion');
  const [registration, setRegistration] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Veuillez saisir un nom ou un identifiant pour le véhicule/camion.");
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
      setError("Une erreur est survenue lors de l'ajout du véhicule.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/40 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 text-gray-950 dark:text-white shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/20 dark:border-gray-800">
          <div className="flex items-center gap-2.5 text-[#B8860B] dark:text-[#D4AF37]">
            <div className="p-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30">
              <Car className="w-5 h-5" />
            </div>
            <h3 className="font-serif font-black text-sm text-gray-950 dark:text-white">Ajouter un Véhicule / Camion</h3>
          </div>
          <button 
            onClick={onClose} 
            aria-label="Fermer"
            className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer transition-colors"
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

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-gray-700 dark:text-gray-300 font-bold mb-1.5">Nom / Identifiant du véhicule ou camion *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Camion Fret Abidjan 02 ou VTC VIP"
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#05070D] border border-[#D4AF37]/40 dark:border-gray-700 focus:border-[#D4AF37] text-gray-950 dark:text-white outline-none font-sans"
            />
          </div>

          <div>
            <label className="block text-gray-700 dark:text-gray-300 font-bold mb-1.5">Type de véhicule / Flotte</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as VehicleType)}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#05070D] border border-[#D4AF37]/40 dark:border-gray-700 focus:border-[#D4AF37] text-gray-950 dark:text-white outline-none cursor-pointer"
            >
              <option value="Camion">Camion de transport / Poids lourd</option>
              <option value="Camion">Citerne / Hydrocarbures</option>
              <option value="Voiture">Mini-car / Gbaka de transport</option>
              <option value="VTC">VTC / Berline VIP</option>
              <option value="Taxi">Taxi communal / Compteur</option>
              <option value="Livraison">Fourgonnette de livraison</option>
              <option value="Moto">Moto / Courrier rapide</option>
              <option value="Voiture">Véhicule de patrouille / Sécurité</option>
              <option value="Autre">Autre</option>
            </select>
          </div>

          <div>
            <label className="block text-gray-700 dark:text-gray-300 font-bold mb-1.5">Immatriculation officielle</label>
            <input
              type="text"
              value={registration}
              onChange={(e) => setRegistration(e.target.value)}
              placeholder="Ex: CI-4892-GH ou IMMAT-CI"
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#05070D] border border-[#D4AF37]/40 dark:border-gray-700 focus:border-[#D4AF37] text-gray-950 dark:text-white outline-none font-mono"
            />
          </div>

          <div className="pt-3 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:flex-1 min-h-[48px] px-4 py-3.5 rounded-2xl bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs cursor-pointer transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:flex-1 min-h-[48px] px-4 py-3.5 rounded-2xl bg-[#D4AF37] hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 cursor-pointer transition-all active:scale-[0.98]"
            >
              {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin text-black" /> : <Plus className="w-4 h-4 text-black" />}
              <span>Enregistrer le véhicule</span>
            </button>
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
      setError(`Limite atteinte (${currentCount} / ${maxMembers}). Passez au forfait supérieur.`);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#0D1527] border border-amber-500/30 rounded-2xl p-5 space-y-4 text-white shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-gray-800">
          <div className="flex items-center gap-2 text-amber-400">
            <Users className="w-5 h-5" />
            <h3 className="font-serif font-black text-sm">Inviter un collaborateur</h3>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLimitReached ? (
          <div className="p-4 rounded-xl bg-purple-500/15 border border-purple-500/40 text-purple-200 text-xs space-y-3">
            <div className="flex items-center gap-2 text-purple-300">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <strong className="font-bold text-sm">Limite de membres atteinte !</strong>
            </div>
            <p className="leading-relaxed">
              Votre forfait <strong>{currentPlanId}</strong> est limité à {maxMembers} membres. Pour ajouter plus de collaborateurs, passez à l'offre <strong>Ultra</strong>.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPlans();
              }}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow"
            >
              <Sparkles className="w-4 h-4" />
              <span>Passer à Ultra</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {error && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-gray-300 font-bold mb-1">Nom complet *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Kouamé Jean"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-bold mb-1">Email ou Numéro de téléphone *</label>
              <input
                type="text"
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
                placeholder="kouame@entreprise.ci ou 0707070707"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-bold mb-1">Rôle d'accès</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as MemberRole)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
              >
                <option value="MEMBER">Membre d'équipe</option>
                <option value="ADMIN">Administrateur de Flotte</option>
              </select>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold text-xs"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow disabled:opacity-50"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                <span>Envoyer l'invitation</span>
              </button>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-[#0D1527] border border-red-500/30 rounded-2xl p-5 space-y-4 text-white shadow-2xl">
        <div className="flex items-center gap-2 text-red-400">
          <Trash2 className="w-5 h-5 shrink-0" />
          <h3 className="font-serif font-black text-sm">{title}</h3>
        </div>

        <p className="text-xs text-gray-300 leading-relaxed">{message}</p>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold text-xs"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow disabled:opacity-50"
          >
            {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            <span>Supprimer</span>
          </button>
        </div>
      </div>
    </div>
  );
};
