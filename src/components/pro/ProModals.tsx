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
}

export const CreateBusinessModal: React.FC<CreateBusinessModalProps> = ({
  isOpen,
  onClose,
  onSubmit
}) => {
  const [companyName, setCompanyName] = useState('');
  const [sector, setSector] = useState<SectorType>('Transport');
  const [contactEmail, setContactEmail] = useState('');
  const [rccm, setRccm] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
            <h3 className="font-serif font-black text-sm">Configurer mon Espace Entreprise</h3>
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
  const [type, setType] = useState<VehicleType>('Taxi');
  const [registration, setRegistration] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Veuillez saisir un nom ou un identifiant pour le véhicule.");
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#0D1527] border border-amber-500/30 rounded-2xl p-5 space-y-4 text-white shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-gray-800">
          <div className="flex items-center gap-2 text-amber-400">
            <Car className="w-5 h-5" />
            <h3 className="font-serif font-black text-sm">Ajouter un véhicule à la flotte</h3>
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
            <label className="block text-gray-300 font-bold mb-1">Nom / Identifiant du véhicule *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Taxi Cocody 04"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-gray-300 font-bold mb-1">Type de véhicule</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as VehicleType)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#070B14] border border-gray-800 focus:border-amber-500 text-white outline-none"
            >
              <option value="Taxi">Taxi Compteur / Communal</option>
              <option value="VTC">VTC / Berline VIP</option>
              <option value="Moto">Moto / Courrier</option>
              <option value="Voiture">Voiture de Service</option>
              <option value="Camion">Camion / Fret</option>
              <option value="Livraison">Fourgonnette Livraison</option>
              <option value="Autre">Autre</option>
            </select>
          </div>

          <div>
            <label className="block text-gray-300 font-bold mb-1">Immatriculation</label>
            <input
              type="text"
              value={registration}
              onChange={(e) => setRegistration(e.target.value)}
              placeholder="Ex: CI-4892-GH"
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
              {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>Ajouter au parc</span>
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
              Votre forfait <strong>{currentPlanId}</strong> est limité à {maxMembers} membres. Pour ajouter plus de collaborateurs, passez à l'offre <strong>ENTERPRISE</strong>.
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
              <span>Passer à ENTERPRISE</span>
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
                <option value="MEMBER">Conducteur / Gestionnaire Terrain</option>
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
