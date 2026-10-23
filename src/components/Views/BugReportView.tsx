import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Bug, 
  Send, 
  Camera, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Layers, 
  Info,
  Loader2,
  LogIn
} from 'lucide-react';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { UserFeedbackRepository } from '../../repositories/UserFeedbackRepository';
import { MediaUploadService } from '../../services/MediaUploadService';
import { useAuth } from '../../context/AuthContext';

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
  'Wallet & Recharges',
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
  'Wallet / Portefeuille',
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
    if (!description.trim()) {
      setErrorMessage('Veuillez décrire le problème rencontré.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      let uploadedUrl: string | undefined = undefined;

      // Téléversement média si présent
      if (mediaFile) {
        try {
          const uploadRes = await MediaUploadService.uploadFile(mediaFile, 'reports/images');
          if (uploadRes.success && uploadRes.mediaUrl) {
            uploadedUrl = uploadRes.mediaUrl;
          }
        } catch (uploadErr) {
          console.warn('[BugReportView] Media upload warning, continuing without media:', uploadErr);
        }
      }

      // Enregistrement réel dans UserFeedbackRepository
      const created = await UserFeedbackRepository.createBugReport({
        category,
        description,
        affectedModule,
        mediaUrl: uploadedUrl,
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

  // Contenu du formulaire et des états (succès / auth / saisie)
  const renderFormContent = () => {
    if (submittedId) {
      return (
        <div className="p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-center space-y-4 shadow-sm animate-in fade-in zoom-in-95">
          <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-black font-serif text-[#171513] dark:text-white">
              Merci, votre retour est envoyé à l'équipe
            </h2>
            <p className="text-xs text-[#6B6661] dark:text-gray-400 leading-relaxed">
              Votre signalement a été enregistré dans le registre technique AfriSOS. Notre équipe l'analysera avec attention.
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 font-mono text-xs">
            <span className="text-[10px] text-[#6B6661] block">RÉFÉRENCE DU TICKET</span>
            <strong className="text-[#D4AF37]">{submittedId}</strong>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-full py-3 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      );
    }

    if (!isUserAuthenticated) {
      return (
        <div className="p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#111114] border border-amber-500/30 text-center space-y-4 shadow-sm animate-in fade-in">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-black font-serif text-gray-900 dark:text-white">
              Connectez-vous pour envoyer votre retour
            </h3>
            <p className="text-xs text-[#6B6661] dark:text-gray-400 leading-relaxed max-w-sm mx-auto">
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
        <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#1A2234] border border-[#D4AF37]/20 flex items-start gap-2.5 text-xs">
          <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed">
            Décrivez précisément ce qui ne fonctionne pas, le comportement attendu et les étapes pour reproduire l'anomalie.
          </p>
        </div>

        {/* Message d'erreur */}
        {errorMessage && (
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center gap-2 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* 1. Catégorie du bug */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
            Catégorie du problème
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full p-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
          >
            {BUG_CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        {/* 2. Module concerné */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Page ou Module concerné</span>
          </label>
          <select
            value={affectedModule}
            onChange={(e) => setAffectedModule(e.target.value)}
            className="w-full p-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
          >
            {MODULE_OPTIONS.map(mod => (
              <option key={mod} value={mod}>{mod}</option>
            ))}
          </select>
        </div>

        {/* 3. Description détaillée */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
            Description du bug <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={isModal ? 3 : 5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Exemple : Lorsque je clique sur le bouton de géolocalisation, la carte se bloque..."
            className="w-full p-3.5 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:outline-none focus:border-[#D4AF37] leading-relaxed resize-none"
          />
        </div>

        {/* 4. Capture d'écran (optionnel) */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400 flex items-center gap-1.5">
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
            <div className="relative rounded-2xl overflow-hidden border border-[#E5E0D5] dark:border-gray-800 bg-black/10">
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
              className="w-full p-3.5 rounded-2xl border-2 border-dashed border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#111114] flex flex-col items-center justify-center gap-1 text-gray-500 hover:text-[#D4AF37] transition-all cursor-pointer"
            >
              <Camera className="w-5 h-5 text-[#D4AF37]" />
              <span className="text-xs font-bold">Ajouter une capture d'écran</span>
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
  if (isModal) {
    if (typeof document === 'undefined') return null;
    return createPortal(
      <div 
        data-desktop-overlay="true"
        className="fixed inset-0 z-[99999] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
        onClick={handleClose}
      >
        <div 
          className="w-full max-w-lg bg-[#FBF9F4] dark:bg-[#0E0E0E] text-[#171513] dark:text-[#F5F1E6] border-t sm:border border-[#E5E0D5] dark:border-gray-800 rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[85dvh] shadow-2xl animate-in slide-in-from-bottom-6 duration-300 overflow-hidden pb-[env(safe-area-inset-bottom)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Poignée tactile mobile */}
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-700 mx-auto mt-2.5 mb-1 shrink-0" />

          {/* En-tête Modal avec croix ✕ */}
          <div className="px-4 py-2.5 border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 bg-[#FFFFFF] dark:bg-[#0E0E0E]">
            <div className="flex items-center gap-2 min-w-0">
              <Bug className="w-4 h-4 text-red-500 shrink-0" />
              <h2 className="text-xs font-black font-serif uppercase tracking-tight truncate">
                Signaler un bug
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-white/10 transition-colors flex items-center justify-center cursor-pointer"
              title="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Corps du formulaire défilable */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 overscroll-contain">
            {renderFormContent()}
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Mode NORMAL : Écran plein standard
  return (
    <div className="h-full w-full flex flex-col bg-[#FBF9F4] dark:bg-[#050505] text-[#171513] dark:text-[#F5F1E6] font-sans transition-colors duration-300">
      {/* Header Android-First */}
      <header className="px-4 py-3 bg-[#FFFFFF] dark:bg-[#0E0E0E] border-b border-[#E5E0D5] dark:border-gray-800 flex items-center gap-3 sticky top-0 z-10 shadow-xs">
        <AndroidBackButton onClick={handleClose} label="Retour" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <Bug className="w-4 h-4 text-red-500" />
            <h1 className="text-sm font-black font-serif uppercase tracking-tight truncate">
              Signaler un bug
            </h1>
          </div>
          <p className="text-[10px] text-[#6B6661] dark:text-gray-400 font-medium truncate">
            Aidez-nous à corriger les anomalies techniques
          </p>
        </div>
      </header>

      {/* Corps du formulaire */}
      <div className="flex-1 overflow-y-auto p-4 max-w-xl mx-auto w-full space-y-4">
        {renderFormContent()}
      </div>
    </div>
  );
};
