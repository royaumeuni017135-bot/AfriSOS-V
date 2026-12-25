import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Bug, 
  Send, 
  Camera, 
  X, 
  AlertCircle, 
  Layers, 
  Info,
  Loader2,
  LogIn,
  CheckCircle2
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { UserFeedbackRepository } from '../../repositories/UserFeedbackRepository';
import { MediaUploadService } from '../../services/MediaUploadService';
import { useAuth } from '../../context/AuthContext';
import { useFeatureBlocked } from '../../context/ModuleRegistryContext';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';

export interface BugReportViewProps {
  onBack?: () => void;
  onClose?: () => void;
  onSuccess?: (id: string) => void;
  defaultModule?: string;
  isModal?: boolean;
  initialDescription?: string;
  source?: 'raphael' | 'app';
}

const BUG_CATEGORIES = [
  'Interface / Affichage',
  'Carte & Géolocalisation GPS',
  'Signalement & Médias',
  'Trajet protégé',
  'Boutique & Paiements',
  'SOS & Urgences',
  'Connexion & Compte',
  'Autre anomalie'
];

const MODULE_OPTIONS = [
  'Accueil (Home)',
  'Carte (MapView)',
  'Signalement (ReportView)',
  'Trajet protégé',
  'Fil d\'actualités / Publications',
  'Notifications',
  'Boutique / Jetons',
  'Profil & Paramètres',
  'Bouton SOS',
  'Autre'
];

export const BugReportView: React.FC<BugReportViewProps> = ({ 
  onBack, 
  onClose,
  onSuccess,
  defaultModule,
  isModal = false,
  initialDescription = '',
  source
}) => {
  const { user, isGuest, triggerAuthRequiredModal } = useAuth();
  const ticketOff = useFeatureBlocked('support_ticket');
  const handleClose = onClose || onBack || (() => {});
  
  const [category, setCategory] = useState<string>(BUG_CATEGORIES[0]);
  const [affectedModule, setAffectedModule] = useState<string>(defaultModule || MODULE_OPTIONS[0]);
  const [description, setDescription] = useState(initialDescription || '');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialDescription) {
      setDescription(initialDescription);
    }
  }, [initialDescription]);

  const isUserAuthenticated = Boolean(user && !isGuest && user.id && user.id !== 'guest_user_id');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Seules les captures d\'écran et images (JPG, PNG, WebP) sont autorisées.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('L\'image ne doit pas dépasser 10 Mo.');
      return;
    }

    setErrorMessage(null);
    setMediaFile(file);
    const previewUrl = URL.createObjectURL(file);
    setMediaPreview(previewUrl);
  };

  const handleRemoveMedia = () => {
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setMediaFile(null);
    setMediaPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUserAuthenticated) {
      triggerAuthRequiredModal("Connectez-vous pour envoyer votre retour.");
      return;
    }

    if (!assertEmailVerifiedForAction()) {
      setErrorMessage(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }

    if (!description.trim()) {
      setErrorMessage('Veuillez décrire le problème rencontré.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      let uploadedMediaUrl: string | undefined = undefined;

      if (mediaFile) {
        try {
          const uploadRes = await MediaUploadService.uploadFile(
            mediaFile,
            'reports/images',
            (_status, progress) => {
              console.log(`[BugReportView] Upload capture: ${progress}%`);
            }
          );
          if (uploadRes.success && uploadRes.mediaUrl) {
            uploadedMediaUrl = uploadRes.mediaUrl;
          }
        } catch (uploadErr) {
          console.warn('[BugReportView] Media upload warning, continuing without media:', uploadErr);
        }
      }

      const created = await UserFeedbackRepository.createBugReport({
        category,
        affectedModule,
        description,
        mediaUrl: uploadedMediaUrl,
        user,
        source
      });

      setSubmittedId(created.id);
      if (onSuccess) {
        onSuccess(created.id);
      }
    } catch (err: any) {
      console.error('[BugReportView] Error submitting bug report:', err);
      setErrorMessage(err?.message || 'Une erreur est survenue lors de l\'envoi du signalement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderFormContent = () => {
    if (submittedId) {
      return (
        <div className="p-6 rounded-3xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-black font-serif text-white light:text-[#171513]">
              Merci, votre retour est envoyé à l'équipe
            </h2>
            <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
              Votre signalement a été enregistré dans le registre technique AfriSOS. Notre équipe l'analysera avec attention.
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] font-mono text-xs">
            <span className="text-[10px] text-gray-400 light:text-[#6B6661] block mb-1">RÉFÉRENCE DU TICKET</span>
            <strong className="text-[#D4AF37] text-sm tracking-wider">{submittedId}</strong>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-full py-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      );
    }

    if (!isUserAuthenticated) {
      return (
        <div className="p-6 rounded-3xl bg-[#111114] light:bg-[#FFFFFF] border border-amber-500/30 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 text-amber-400 light:text-amber-600 flex items-center justify-center mx-auto border border-amber-500/20">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-black font-serif text-white light:text-gray-900">
              Connectez-vous pour envoyer votre retour
            </h3>
            <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed max-w-sm mx-auto">
              Un compte citoyen AfriSOS est requis pour authentifier et transmettre ce signalement à l'équipe technique.
            </p>
          </div>
          <button
            type="button"
            onClick={() => triggerAuthRequiredModal("Connectez-vous pour envoyer votre retour.")}
            className="py-3 px-6 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer inline-flex items-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            <span>Se connecter</span>
          </button>
        </div>
      );
    }

    return (
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Bannière explicative */}
        <div className="p-3.5 rounded-2xl bg-[#121620] light:bg-[#FAF7F0] border border-[#D4AF37]/30 flex items-start gap-2.5 text-xs shadow-xs">
          <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <p className="text-[11px] text-gray-300 light:text-[#57524D] leading-relaxed">
            Décrivez précisément ce qui ne fonctionne pas, le comportement attendu et les étapes pour reproduire l'anomalie.
          </p>
        </div>

        {/* Message d'erreur */}
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 light:text-red-600 flex items-center gap-2 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* 1. Catégorie du bug */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661]">
            Catégorie du problème
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full p-3.5 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs font-bold text-white light:text-[#171513] focus:outline-none focus:border-[#D4AF37] transition-colors"
          >
            {BUG_CATEGORIES.map(cat => (
              <option key={cat} value={cat} className="bg-[#111114] light:bg-[#FFFFFF] text-white light:text-[#171513]">
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Module concerné */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Page ou Module concerné</span>
          </label>
          <select
            value={affectedModule}
            onChange={(e) => setAffectedModule(e.target.value)}
            className="w-full p-3.5 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs font-bold text-white light:text-[#171513] focus:outline-none focus:border-[#D4AF37] transition-colors"
          >
            {MODULE_OPTIONS.map(mod => (
              <option key={mod} value={mod} className="bg-[#111114] light:bg-[#FFFFFF] text-white light:text-[#171513]">
                {mod}
              </option>
            ))}
          </select>
        </div>

        {/* 3. Description détaillée */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661]">
            Description du bug <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={isModal ? 3 : 5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Exemple : Lorsque je clique sur le bouton de géolocalisation, la carte se bloque..."
            className="w-full p-3.5 rounded-2xl bg-[#111114] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-gray-400 focus:outline-none focus:border-[#D4AF37] leading-relaxed resize-none transition-colors"
          />
        </div>

        {/* 4. Capture d'écran (optionnel) */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661] flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Capture d'écran (Optionnel)</span>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {mediaPreview ? (
            <div className="relative rounded-2xl overflow-hidden border border-gray-800 light:border-[#E5E0D5] bg-black/20">
              <img 
                src={mediaPreview} 
                alt="Capture du bug" 
                className="w-full h-36 sm:h-44 object-cover"
              />
              <button
                type="button"
                onClick={handleRemoveMedia}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-black transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full p-3.5 rounded-2xl border-2 border-dashed border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 bg-[#111114] light:bg-[#FFFFFF] flex flex-col items-center justify-center gap-1 text-gray-400 light:text-gray-500 hover:text-[#D4AF37] transition-all cursor-pointer"
            >
              <Camera className="w-5 h-5 text-[#D4AF37]" />
              <span className="text-xs font-bold text-gray-200 light:text-gray-800">Ajouter une capture d'écran</span>
              <span className="text-[10px] text-gray-400">JPG, PNG ou WebP (max 10 Mo)</span>
            </button>
          )}
        </div>

        {/* Bouton d'envoi */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting || !description.trim()}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-all disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Enregistrement du bug...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Envoyer le signalement</span>
              </>
            )}
          </button>
        </div>
      </form>
    );
  };

  // Mode MODAL : Feuille du bas flottante via Portail
  // Fonction coupée par le Fondateur (module « Support — Signalement de Bug & Suggestions »)
  if (ticketOff) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-4 p-6 text-center bg-[#050505] light:bg-[#FBF9F4] text-white light:text-[#171513]">
        <Bug className="w-8 h-8 text-[#D4AF37]" />
        <p className="text-sm font-bold">Le signalement de bugs est momentanément indisponible.</p>
        <button type="button" onClick={handleClose} className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-extrabold cursor-pointer">Retour</button>
      </div>
    );
  }

  if (isModal) {
    if (typeof document === 'undefined') return null;
    return createPortal(
      <div 
        data-desktop-overlay="true"
        className="fixed inset-0 z-[99999] bg-black/80 backdrop-blur-lg flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={handleClose}
      >
        <div 
          className="w-full max-w-lg bg-[#0E0E0E] light:bg-[#FBF9F4] text-white light:text-[#171513] border-t sm:border border-gray-800 light:border-[#E5E0D5] rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[85dvh] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Poignée tactile mobile */}
          <div className="w-10 h-1 rounded-full bg-gray-700 light:bg-gray-300 mx-auto mt-2.5 mb-1 shrink-0" />

          {/* En-tête Modal avec croix ✕ */}
          <div className="px-4 py-2.5 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-3 shrink-0 bg-[#0E0E0E] light:bg-[#FFFFFF]">
            <div className="flex items-center gap-2 min-w-0">
              <Bug className="w-4 h-4 text-red-500 shrink-0" />
              <h2 className="text-xs font-black font-serif uppercase tracking-tight truncate text-white light:text-[#171513]">
                Signaler un bug
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-full text-gray-400 hover:text-white light:text-gray-500 light:hover:text-gray-900 bg-white/10 light:bg-gray-100 transition-colors flex items-center justify-center cursor-pointer"
              title="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Corps du formulaire défilable */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-4 overscroll-contain afrisos-keyboard-scroll-pad">
            {renderFormContent()}
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Mode NORMAL : Écran plein standard
  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#050505] light:bg-[#FBF9F4] text-white light:text-[#171513] font-sans">
      {/* Header Partagé Officiel AfriSOS */}
      <PageHeader
        title="Signaler un bug"
        subtitle="Aidez-nous à corriger les anomalies techniques"
        icon={Bug}
        onBack={handleClose}
        className="mx-0 mt-0 rounded-none mb-0 shrink-0 sticky top-0 z-10"
      />

      {/* Corps du formulaire */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 max-w-xl mx-auto w-full space-y-4 afrisos-keyboard-scroll-pad">
        {renderFormContent()}
      </div>
    </div>
  );
};
