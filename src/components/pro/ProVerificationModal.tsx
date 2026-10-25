import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  X, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  FileText, 
  Building2, 
  UserCheck, 
  Smartphone,
  ChevronRight,
  Info
} from 'lucide-react';
import { ProButton } from './ProButton';
import { VerificationLevel, VerificationRequest } from '../../types/verification';
import { VerificationService } from '../../services/verificationService';
import { MediaUploadService } from '../../services/MediaUploadService';
import { auth } from '../../config/firebase';

interface ProVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  businessId: string;
  businessName: string;
  onSuccess?: () => void;
}

export const ProVerificationModal: React.FC<ProVerificationModalProps> = ({
  isOpen,
  onClose,
  businessId,
  businessName,
  onSuccess
}) => {
  const [level, setLevel] = useState<VerificationLevel>('IDENTITY');
  const [step, setStep] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [fetchingRequest, setFetchingRequest] = useState<boolean>(true);
  const [existingRequest, setExistingRequest] = useState<VerificationRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Identity Form
  const [legalName, setLegalName] = useState<string>('');
  const [idFrontKey, setIdFrontKey] = useState<string>('');
  const [idBackKey, setIdBackKey] = useState<string>('');
  const [selfieKey, setSelfieKey] = useState<string>('');

  // Company Form
  const [rccmNumber, setRccmNumber] = useState<string>('');
  const [rccmDocKey, setRccmDocKey] = useState<string>('');
  const [nif, setNif] = useState<string>('');

  // Payment Form
  const [paymentMethod, setPaymentMethod] = useState<string>('wave');
  const [payerPhone, setPayerPhone] = useState<string>('');
  const [payerName, setPayerName] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [transferTimestamp, setTransferTimestamp] = useState<string>(new Date().toISOString().slice(0, 16));
  const [proofKey, setProofKey] = useState<string>('');

  // Upload Progress
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Supplement Form State (pour NEEDS_INFO)
  const [supplementMessage, setSupplementMessage] = useState<string>('');
  const [supplementIdFrontKey, setSupplementIdFrontKey] = useState<string>('');
  const [supplementIdBackKey, setSupplementIdBackKey] = useState<string>('');
  const [supplementSelfieKey, setSupplementSelfieKey] = useState<string>('');
  const [supplementRccmDocKey, setSupplementRccmDocKey] = useState<string>('');
  const [submittingSupplement, setSubmittingSupplement] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && businessId) {
      loadMyRequest();
    }
  }, [isOpen, businessId]);

  const loadMyRequest = async () => {
    setFetchingRequest(true);
    const res = await VerificationService.getMyRequest(businessId);
    if (res.success && res.request) {
      setExistingRequest(res.request);
    } else {
      setExistingRequest(null);
    }
    setFetchingRequest(false);
  };

  const handleSupplementSubmit = async () => {
    setErrorMsg('');
    if (!existingRequest) return;
    if (!supplementMessage.trim() && !supplementIdFrontKey && !supplementIdBackKey && !supplementSelfieKey && !supplementRccmDocKey) {
      setErrorMsg("Veuillez saisir un message explicatif ou téléverser les documents demandés.");
      return;
    }
    setSubmittingSupplement(true);
    try {
      const user = auth.currentUser;
      if (!user) {
        setErrorMsg("Authentification requise.");
        setSubmittingSupplement(false);
        return;
      }
      const token = await user.getIdToken();
      const files: Record<string, string> = {};
      if (supplementIdFrontKey) files.idFrontKey = supplementIdFrontKey;
      if (supplementIdBackKey) files.idBackKey = supplementIdBackKey;
      if (supplementSelfieKey) files.selfieKey = supplementSelfieKey;
      if (supplementRccmDocKey) files.rccmDocKey = supplementRccmDocKey;

      const response = await fetch('/api/verification/supplement', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          requestId: existingRequest.id,
          message: supplementMessage.trim(),
          files
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setErrorMsg(data.error || "Erreur lors de l'envoi du complément.");
      } else {
        setSupplementMessage('');
        setSupplementIdFrontKey('');
        setSupplementIdBackKey('');
        setSupplementSelfieKey('');
        setSupplementRccmDocKey('');
        await loadMyRequest();
        if (onSuccess) onSuccess();
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Erreur lors de la transmission du complément.");
    } finally {
      setSubmittingSupplement(false);
    }
  };

  if (!isOpen) return null;

  const handleFileUpload = async (
    file: File, 
    fieldSetter: (key: string) => void,
    fieldName: string
  ) => {
    setUploadingField(fieldName);
    setErrorMsg('');
    try {
      const folder = `verifications/${businessId}`;
      const result = await MediaUploadService.uploadFile(file, folder as any);
      if (result.success && result.objectKey) {
        fieldSetter(result.objectKey);
      } else {
        setErrorMsg(result.error || `Échec du téléversement pour ${fieldName}`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Erreur lors de l\'envoi du fichier');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!proofKey) {
      setErrorMsg('Veuillez téléverser la preuve de paiement (reçu de virement).');
      return;
    }

    if (!idFrontKey || !idBackKey || !selfieKey) {
      setErrorMsg('Veuillez téléverser tous les documents d\'identité requis (Recto, Verso et Selfie).');
      return;
    }

    if (level === 'COMPANY' && (!rccmNumber || !rccmDocKey)) {
      setErrorMsg('Veuillez remplir le numéro RCCM et téléverser le registre de commerce.');
      return;
    }

    setLoading(true);

    const payload = {
      businessId,
      level,
      payment: {
        method: paymentMethod,
        payerPhone,
        payerName,
        transactionRef,
        transferTimestamp: new Date(transferTimestamp).toISOString(),
        proofKey
      },
      identity: {
        legalName,
        idFrontKey,
        idBackKey,
        selfieKey
      },
      company: level === 'COMPANY' ? {
        rccmNumber,
        rccmDocKey,
        nif
      } : undefined
    };

    const res = await VerificationService.submitRequest(payload);
    setLoading(false);

    if (res.success) {
      await loadMyRequest();
      if (onSuccess) onSuccess();
    } else {
      setErrorMsg(res.error || 'Erreur lors de la soumission.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-lg bg-[#FAF8F5] dark:bg-[#121620] border border-[#E5DFD5] dark:border-[#2A303C] rounded-3xl shadow-2xl p-6 text-[#171513] dark:text-white max-h-[90vh] overflow-y-auto afrisos-keyboard-scroll-pad">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E5DFD5] dark:border-[#2A303C]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-base leading-tight">Vérification Officielle Pro</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">{businessName}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/20 transition-all cursor-pointer"
          >
            <X className="w-5 h-5 text-gray-500 dark:text-gray-300" />
          </button>
        </div>

        {fetchingRequest ? (
          <div className="py-12 text-center text-gray-500 dark:text-gray-400 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold">Chargement des données de vérification...</p>
          </div>
        ) : existingRequest && (existingRequest.status === 'SUBMITTED' || existingRequest.status === 'APPROVED' || existingRequest.status === 'NEEDS_INFO') ? (
          /* Existing Request Status View */
          <div className="py-6 space-y-6">
            {existingRequest.status === 'SUBMITTED' && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-start gap-3">
                <Clock className="w-6 h-6 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-sm">Dossier en cours d'examen</h4>
                  <p className="text-xs mt-1 leading-relaxed">
                    Votre demande de vérification est en cours d'analyse par l'équipe d'audit. Les pièces sont vérifiées en toute sécurité.
                  </p>
                </div>
              </div>
            )}

            {existingRequest.status === 'APPROVED' && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-sm">Établissement Certifié & Vérifié</h4>
                  <p className="text-xs mt-1 leading-relaxed">
                    Félicitations ! Votre entreprise bénéficie du badge officiel certifié. 
                    Niveau : <span className="font-black uppercase">{existingRequest.level}</span>.
                  </p>
                  {existingRequest.timestamps.expiresAt && (
                    <p className="text-[11px] mt-2 text-gray-500 dark:text-gray-400">
                      Valide jusqu'au : {new Date(existingRequest.timestamps.expiresAt).toLocaleDateString('fr-FR')}
                    </p>
                  )}
                </div>
              </div>
            )}

            {existingRequest.status === 'NEEDS_INFO' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-start gap-3">
                  <Info className="w-6 h-6 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="font-bold text-sm">Complément d'information requis</h4>
                    <p className="text-xs mt-1 leading-relaxed">
                      L'auditeur demande des clarifications ou pièces complémentaires sur votre dossier :
                    </p>
                    {existingRequest.review?.noteToUser && (
                      <div className="mt-2.5 p-3 rounded-xl bg-white dark:bg-[#1A1F2E] border border-blue-500/30 text-xs font-sans text-gray-800 dark:text-gray-100 shadow-sm">
                        <span className="font-bold text-blue-600 dark:text-blue-400 block mb-1">Note du fondateur :</span>
                        "{existingRequest.review.noteToUser}"
                      </div>
                    )}
                  </div>
                </div>

                {/* Formulaire pour compléter le dossier */}
                <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] space-y-3.5 text-xs">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#171513] dark:text-white">
                    <FileText className="w-4 h-4 text-[#D4AF37]" />
                    <span>Compléter mon dossier</span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Votre réponse / Explications (500 caractères maximum)
                    </label>
                    <textarea
                      value={supplementMessage}
                      onChange={(e) => setSupplementMessage(e.target.value.slice(0, 500))}
                      rows={3}
                      placeholder="Précisez ici les informations ou clarifications demandées..."
                      className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] dark:border-[#2A303C] bg-white dark:bg-[#121620] text-xs focus:outline-none focus:border-[#D4AF37]"
                    />
                    <div className="text-[10px] text-right text-gray-400 mt-0.5">
                      {supplementMessage.length} / 500 caractères
                    </div>
                  </div>

                  <div className="pt-2 border-t border-gray-100 dark:border-white/5 space-y-2">
                    <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 block">
                      Nouvelles pièces justificatives (si de nouveaux documents sont demandés) :
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-gray-500 block mb-1">Pièce d'identité (Recto)</label>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFileUpload(f, setSupplementIdFrontKey, "idFrontKey");
                          }}
                          className="text-[10px] w-full file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-[#D4AF37]/15 file:text-[#D4AF37] file:font-semibold file:cursor-pointer"
                        />
                        {supplementIdFrontKey && <span className="text-[10px] text-emerald-500 font-bold block mt-0.5">✓ Document téléversé</span>}
                      </div>
                      <div>
                        <label className="text-[11px] text-gray-500 block mb-1">Pièce d'identité (Verso)</label>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFileUpload(f, setSupplementIdBackKey, "idBackKey");
                          }}
                          className="text-[10px] w-full file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-[#D4AF37]/15 file:text-[#D4AF37] file:font-semibold file:cursor-pointer"
                        />
                        {supplementIdBackKey && <span className="text-[10px] text-emerald-500 font-bold block mt-0.5">✓ Document téléversé</span>}
                      </div>
                      <div>
                        <label className="text-[11px] text-gray-500 block mb-1">Photo Selfie avec pièce</label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleFileUpload(f, setSupplementSelfieKey, "selfieKey");
                          }}
                          className="text-[10px] w-full file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-[#D4AF37]/15 file:text-[#D4AF37] file:font-semibold file:cursor-pointer"
                        />
                        {supplementSelfieKey && <span className="text-[10px] text-emerald-500 font-bold block mt-0.5">✓ Photo téléversée</span>}
                      </div>
                      {existingRequest.level === 'COMPANY' && (
                        <div>
                          <label className="text-[11px] text-gray-500 block mb-1">Registre RCCM</label>
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleFileUpload(f, setSupplementRccmDocKey, "rccmDocKey");
                            }}
                            className="text-[10px] w-full file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-[#D4AF37]/15 file:text-[#D4AF37] file:font-semibold file:cursor-pointer"
                          />
                          {supplementRccmDocKey && <span className="text-[10px] text-emerald-500 font-bold block mt-0.5">✓ Document RCCM téléversé</span>}
                        </div>
                      )}
                    </div>
                  </div>

                  <ProButton 
                    onClick={handleSupplementSubmit}
                    disabled={submittingSupplement || !!uploadingField}
                    isLoading={submittingSupplement}
                    className="w-full mt-2"
                  >
                    Compléter mon dossier
                  </ProButton>
                </div>
              </div>
            )}

            {/* Request Summary Card */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] space-y-3 text-xs">
              <div className="flex justify-between border-b border-gray-100 dark:border-white/5 pb-2">
                <span className="text-gray-500">Référence demande :</span>
                <span className="font-mono font-bold">{existingRequest.id}</span>
              </div>
              <div className="flex justify-between border-b border-gray-100 dark:border-white/5 pb-2">
                <span className="text-gray-500">Niveau visé :</span>
                <span className="font-bold">{existingRequest.level === 'COMPANY' ? 'Entreprise & RCCM' : 'Identité Pro'}</span>
              </div>
              <div className="flex justify-between border-b border-gray-100 dark:border-white/5 pb-2">
                <span className="text-gray-500">Paiement :</span>
                <span className="font-mono">{existingRequest.payment.method.toUpperCase()} ({existingRequest.payment.transactionRef})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Date soumission :</span>
                <span>{new Date(existingRequest.timestamps.submittedAt).toLocaleDateString('fr-FR')}</span>
              </div>
            </div>

            <ProButton 
              variant="secondary" 
              onClick={onClose}
              className="w-full"
            >
              Fermer
            </ProButton>
          </div>
        ) : (
          /* Verification Submission Form */
          <form onSubmit={handleSubmit} className="py-4 space-y-5">
            {errorMsg && (
              <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Stepper Header */}
            <div className="flex items-center justify-between text-xs font-bold px-1">
              <span className={step === 1 ? "text-[#D4AF37]" : "text-gray-400"}>1. Niveau</span>
              <ChevronRight className="w-3 h-3 text-gray-400" />
              <span className={step === 2 ? "text-[#D4AF37]" : "text-gray-400"}>2. Documents</span>
              <ChevronRight className="w-3 h-3 text-gray-400" />
              <span className={step === 3 ? "text-[#D4AF37]" : "text-gray-400"}>3. Règlement</span>
            </div>

            {/* STEP 1: Level Selection */}
            {step === 1 && (
              <div className="space-y-4">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500">
                  Choisissez le niveau de certification
                </label>

                <div 
                  onClick={() => setLevel('IDENTITY')}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                    level === 'IDENTITY' 
                      ? "border-[#D4AF37] bg-[#D4AF37]/10" 
                      : "border-[#E5DFD5] dark:border-[#2A303C] bg-white dark:bg-[#1A1F2E]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <UserCheck className="w-6 h-6 text-[#D4AF37]" />
                      <div>
                        <h4 className="font-bold text-sm">Vérification Identité Pro</h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Valide 12 mois • Badge Indépendant Certifié</p>
                      </div>
                    </div>
                    <span className="font-black text-sm text-[#D4AF37]">5 000 XOF</span>
                  </div>
                </div>

                <div 
                  onClick={() => setLevel('COMPANY')}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                    level === 'COMPANY' 
                      ? "border-[#D4AF37] bg-[#D4AF37]/10" 
                      : "border-[#E5DFD5] dark:border-[#2A303C] bg-white dark:bg-[#1A1F2E]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Building2 className="w-6 h-6 text-[#D4AF37]" />
                      <div>
                        <h4 className="font-bold text-sm">Vérification Entreprise & RCCM</h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Valide 1 an • Registre du Commerce & NIF</p>
                      </div>
                    </div>
                    <span className="font-black text-sm text-[#D4AF37]">5 000 XOF</span>
                  </div>
                </div>

                <ProButton 
                  variant="primary"
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-full mt-4"
                  rightIcon={<ChevronRight className="w-4 h-4" />}
                >
                  Continuer vers les documents
                </ProButton>
              </div>
            )}

            {/* STEP 2: Identity & Company Docs */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Nom Légal du Responsable</label>
                  <input 
                    type="text"
                    required
                    placeholder="Ex: Kouassi Jean-Baptiste"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    className="w-full h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs font-medium focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                {/* Upload ID Front */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Pièce d'Identité (Recto)</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="file"
                      id="idFrontInput"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file, setIdFrontKey, 'recto');
                      }}
                    />
                    <label 
                      htmlFor="idFrontInput" 
                      className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-dashed border-[#D4AF37]/50 flex items-center justify-between text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="truncate text-gray-500">{idFrontKey ? "✅ Recto chargé" : "Sélectionner Recto (CNI/Passeport)"}</span>
                      <Upload className="w-4 h-4 text-[#D4AF37]" />
                    </label>
                  </div>
                </div>

                {/* Upload ID Back */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Pièce d'Identité (Verso)</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="file"
                      id="idBackInput"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file, setIdBackKey, 'verso');
                      }}
                    />
                    <label 
                      htmlFor="idBackInput" 
                      className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-dashed border-[#D4AF37]/50 flex items-center justify-between text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="truncate text-gray-500">{idBackKey ? "✅ Verso chargé" : "Sélectionner Verso"}</span>
                      <Upload className="w-4 h-4 text-[#D4AF37]" />
                    </label>
                  </div>
                </div>

                {/* Upload Selfie */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Selfie tenant la pièce</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="file"
                      id="selfieInput"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file, setSelfieKey, 'selfie');
                      }}
                    />
                    <label 
                      htmlFor="selfieInput" 
                      className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-dashed border-[#D4AF37]/50 flex items-center justify-between text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="truncate text-gray-500">{selfieKey ? "✅ Selfie chargé" : "Sélectionner Selfie avec pièce"}</span>
                      <Upload className="w-4 h-4 text-[#D4AF37]" />
                    </label>
                  </div>
                </div>

                {/* Company Fields */}
                {level === 'COMPANY' && (
                  <>
                    <div className="space-y-1 border-t border-[#E5DFD5] dark:border-[#2A303C] pt-3">
                      <label className="block text-xs font-bold text-gray-500 uppercase">Numéro RCCM (Registre Commerce)</label>
                      <input 
                        type="text"
                        required
                        placeholder="Ex: CI-ABJ-2024-B-12345"
                        value={rccmNumber}
                        onChange={(e) => setRccmNumber(e.target.value)}
                        className="w-full h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs font-medium focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-500 uppercase">Document Officiel RCCM (PDF/Photo)</label>
                      <input 
                        type="file"
                        id="rccmDocInput"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(file, setRccmDocKey, 'rccmDoc');
                        }}
                      />
                      <label 
                        htmlFor="rccmDocInput" 
                        className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-dashed border-[#D4AF37]/50 flex items-center justify-between text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <span className="truncate text-gray-500">{rccmDocKey ? "✅ Registre RCCM chargé" : "Sélectionner Scan RCCM"}</span>
                        <Upload className="w-4 h-4 text-[#D4AF37]" />
                      </label>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-gray-500 uppercase">Numéro NIF (Optionnel)</label>
                      <input 
                        type="text"
                        placeholder="Ex: NIF-987654321"
                        value={nif}
                        onChange={(e) => setNif(e.target.value)}
                        className="w-full h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs font-medium focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </>
                )}

                <div className="flex gap-2 pt-2">
                  <ProButton 
                    variant="secondary"
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-1/3"
                  >
                    Retour
                  </ProButton>
                  <ProButton 
                    variant="primary"
                    type="button"
                    onClick={() => {
                      if (!legalName || !idFrontKey || !idBackKey || !selfieKey) {
                        setErrorMsg('Veuillez remplir le nom et téléverser toutes les pièces d\'identité.');
                        return;
                      }
                      setStep(3);
                    }}
                    className="w-2/3"
                    rightIcon={<ChevronRight className="w-4 h-4" />}
                  >
                    Procéder au Paiement
                  </ProButton>
                </div>
              </div>
            )}

            {/* STEP 3: Payment details */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs flex justify-between items-center">
                  <span className="font-bold">Frais de Vérification :</span>
                  <span className="font-black text-sm text-[#D4AF37]">
                    5 000 XOF
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Mode de Règlement</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs font-medium focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="wave">Wave Mobile Money</option>
                    <option value="orange_money">Orange Money</option>
                    <option value="mtn_momo">MTN MoMo</option>
                    <option value="moov_money">Moov Money</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Téléphone Émetteur</label>
                  <input 
                    type="tel"
                    required
                    placeholder="Ex: 0707070707"
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    className="w-full h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs font-medium focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Référence de Transaction Opérateur</label>
                  <input 
                    type="text"
                    required
                    placeholder="Ex: OP-REF-998822"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    className="w-full h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs font-medium focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                {/* Payment Proof upload */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-500 uppercase">Capture d'écran du Reçu de Paiement</label>
                  <input 
                    type="file"
                    id="proofDocInput"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload(file, setProofKey, 'preuve');
                    }}
                  />
                  <label 
                    htmlFor="proofDocInput" 
                    className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#1A1F2E] border border-dashed border-[#D4AF37]/50 flex items-center justify-between text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <span className="truncate text-gray-500">{proofKey ? "✅ Capture du reçu chargée" : "Sélectionner Reçu de virement"}</span>
                    <Upload className="w-4 h-4 text-[#D4AF37]" />
                  </label>
                </div>

                <div className="flex gap-2 pt-2">
                  <ProButton 
                    variant="secondary"
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-1/3"
                  >
                    Retour
                  </ProButton>
                  <ProButton 
                    variant="primary"
                    type="submit"
                    isLoading={loading || uploadingField !== null}
                    className="w-2/3"
                  >
                    Soumettre le Dossier
                  </ProButton>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
