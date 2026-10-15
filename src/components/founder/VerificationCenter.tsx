import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Clock, 
  Search, 
  ExternalLink, 
  Building2, 
  UserCheck, 
  FileText, 
  Eye, 
  Filter,
  RefreshCw,
  CheckSquare,
  Square
} from 'lucide-react';
import { VerificationRequest, VerificationStatus, VerificationChecklist } from '../../types/verification';
import { VerificationService } from '../../services/verificationService';

export const VerificationCenter: React.FC = () => {
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('SUBMITTED');
  const [selectedRequest, setSelectedRequest] = useState<VerificationRequest | null>(null);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Signed URLs cache for viewing private docs
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  // Review Form
  const [decisionReason, setDecisionReason] = useState<string>('');
  const [noteToUser, setNoteToUser] = useState<string>('');
  const [checklist, setChecklist] = useState<VerificationChecklist>({
    legalNameMatches: true,
    idDocumentValid: true,
    selfieMatchesId: true,
    rccmValidIfCompany: true,
    paymentVerified: true,
    businessInfoConsistent: true,
    noDuplicateRccm: true,
    termsAccepted: true
  });

  useEffect(() => {
    loadRequests();
  }, [statusFilter]);

  const loadRequests = async () => {
    setLoading(true);
    const filter = statusFilter === 'ALL' ? undefined : statusFilter;
    const res = await VerificationService.getAdminRequests(filter);
    if (res.success && res.requests) {
      setRequests(res.requests);
    }
    setLoading(false);
  };

  const handleSelectRequest = (req: VerificationRequest) => {
    setSelectedRequest(req);
    setDecisionReason(req.review?.decisionReason || '');
    setNoteToUser(req.review?.noteToUser || '');
    if (req.checklist) {
      setChecklist(req.checklist);
    }
    // Load signed URLs for documents
    fetchSignedUrlsForRequest(req);
  };

  const fetchSignedUrlsForRequest = async (req: VerificationRequest) => {
    const keys: string[] = [
      req.payment.proofKey,
      req.identity.idFrontKey,
      req.identity.idBackKey,
      req.identity.selfieKey,
      ...(req.company?.rccmDocKey ? [req.company.rccmDocKey] : [])
    ];

    for (const key of keys) {
      if (key && !signedUrls[key]) {
        const res = await VerificationService.getSignedUrl(key);
        if (res.success && res.signedUrl) {
          setSignedUrls(prev => ({ ...prev, [key]: res.signedUrl! }));
        }
      }
    }
  };

  const handleReview = async (newStatus: VerificationStatus) => {
    if (!selectedRequest) return;
    setActionLoading(true);
    setErrorMsg('');

    const res = await VerificationService.reviewRequest(
      selectedRequest.id,
      newStatus,
      decisionReason,
      noteToUser,
      checklist
    );

    setActionLoading(false);
    if (res.success) {
      setSelectedRequest(null);
      await loadRequests();
    } else {
      setErrorMsg(res.error || 'Échec du traitement.');
    }
  };

  const toggleChecklist = (key: keyof VerificationChecklist) => {
    setChecklist(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-[#171513] text-white border border-[#2A2623]">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/20 text-[#D4AF37] flex items-center justify-center">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-black tracking-wide">Espace Audit & Certification Pro</h2>
            <p className="text-xs text-gray-400">Vérification d'Identité & Entreprise RCCM (Pôle Fondateur)</p>
          </div>
        </div>
        <button 
          onClick={loadRequests}
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-all cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'SUBMITTED', label: 'En attente' },
          { id: 'NEEDS_INFO', label: 'Compléments requis' },
          { id: 'APPROVED', label: 'Approuvés' },
          { id: 'REJECTED', label: 'Refusés' },
          { id: 'ALL', label: 'Tous' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setStatusFilter(tab.id)}
            className={`px-4 py-2 rounded-2xl text-xs font-black transition-all cursor-pointer ${
              statusFilter === tab.id
                ? 'bg-[#D4AF37] text-[#171513]'
                : 'bg-white dark:bg-[#121620] text-gray-600 dark:text-gray-300 border border-[#E5DFD5] dark:border-[#2A303C]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Requests List */}
      {loading ? (
        <div className="py-12 text-center text-gray-500 flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold">Chargement des dossiers de vérification...</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="p-8 rounded-3xl bg-white dark:bg-[#121620] border border-[#E5DFD5] dark:border-[#2A303C] text-center text-gray-500">
          <p className="text-xs font-medium">Aucun dossier trouvé pour ce filtre.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map(req => (
            <div 
              key={req.id}
              onClick={() => handleSelectRequest(req)}
              className="p-5 rounded-3xl bg-white dark:bg-[#121620] border border-[#E5DFD5] dark:border-[#2A303C] hover:border-[#D4AF37] transition-all cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className={`px-3 py-1 rounded-full text-[10px] font-black tracking-wider uppercase ${
                  req.level === 'COMPANY' 
                    ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20' 
                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                }`}>
                  {req.level === 'COMPANY' ? 'Entreprise RCCM' : 'Identité Pro'}
                </span>

                <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${
                  req.status === 'SUBMITTED' ? 'bg-amber-500/10 text-amber-600' :
                  req.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-600' :
                  req.status === 'NEEDS_INFO' ? 'bg-blue-500/10 text-blue-600' : 'bg-red-500/10 text-red-600'
                }`}>
                  {req.status}
                </span>
              </div>

              <div>
                <h4 className="font-bold text-sm text-[#171513] dark:text-white">{req.identity.legalName}</h4>
                <p className="text-xs text-gray-500">Business ID: {req.businessId}</p>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-gray-100 dark:border-white/5 text-gray-500">
                <span>Paiement : {req.payment.method.toUpperCase()} ({req.feeXof.toLocaleString('fr-FR')} XOF)</span>
                <span>{new Date(req.timestamps.submittedAt).toLocaleDateString('fr-FR')}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Review Modal */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="relative w-full max-w-3xl bg-[#FAF8F5] dark:bg-[#121620] border border-[#E5DFD5] dark:border-[#2A303C] rounded-3xl shadow-2xl p-6 text-[#171513] dark:text-white max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-white/10 pb-4">
              <div>
                <h3 className="text-base font-black">Examen du Dossier #{selectedRequest.id}</h3>
                <p className="text-xs text-gray-500">Demandeur : {selectedRequest.ownerUid}</p>
              </div>
              <button 
                onClick={() => setSelectedRequest(null)}
                className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center font-bold text-xs"
              >
                ✕
              </button>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs">
                {errorMsg}
              </div>
            )}

            {/* Grid 2 cols: Info & Documents / Checklist & Review */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              {/* Left Column: Data & Documents */}
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] space-y-2">
                  <h4 className="font-bold text-xs uppercase text-[#D4AF37]">Informations Générales</h4>
                  <div><span className="text-gray-500">Nom Légal :</span> <strong className="ml-1">{selectedRequest.identity.legalName}</strong></div>
                  <div><span className="text-gray-500">Niveau :</span> <strong className="ml-1">{selectedRequest.level}</strong></div>
                  <div><span className="text-gray-500">Frais payés :</span> <strong className="ml-1">{selectedRequest.feeXof.toLocaleString('fr-FR')} XOF {selectedRequest.isRenewal && '(Renouvellement)'}</strong></div>
                  <div><span className="text-gray-500">Mode :</span> <strong className="ml-1">{selectedRequest.payment.method} ({selectedRequest.payment.payerPhone})</strong></div>
                  <div><span className="text-gray-500">Réf Opérateur :</span> <strong className="ml-1 font-mono">{selectedRequest.payment.transactionRef}</strong></div>
                  {selectedRequest.company && (
                    <>
                      <div><span className="text-gray-500">N° RCCM :</span> <strong className="ml-1 font-mono">{selectedRequest.company.rccmNumber}</strong></div>
                      {selectedRequest.company.nif && <div><span className="text-gray-500">NIF :</span> <strong className="ml-1 font-mono">{selectedRequest.company.nif}</strong></div>}
                    </>
                  )}
                </div>

                {/* Documents Viewer */}
                <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] space-y-3">
                  <h4 className="font-bold text-xs uppercase text-[#D4AF37]">Pièces Justificatives</h4>
                  
                  {[
                    { label: "Recto Identité", key: selectedRequest.identity.idFrontKey },
                    { label: "Verso Identité", key: selectedRequest.identity.idBackKey },
                    { label: "Selfie de Contrôle", key: selectedRequest.identity.selfieKey },
                    { label: "Reçu de Paiement", key: selectedRequest.payment.proofKey },
                    ...(selectedRequest.company?.rccmDocKey ? [{ label: "Scan RCCM", key: selectedRequest.company.rccmDocKey }] : [])
                  ].map(doc => (
                    <div key={doc.label} className="flex items-center justify-between p-2 rounded-xl bg-gray-50 dark:bg-white/5">
                      <span>{doc.label}</span>
                      {signedUrls[doc.key] ? (
                        <a 
                          href={signedUrls[doc.key]} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[#D4AF37] hover:underline font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Voir</span>
                        </a>
                      ) : (
                        <span className="text-gray-400 text-[10px]">Chargement lien...</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Checklist & Actions */}
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] space-y-2">
                  <h4 className="font-bold text-xs uppercase text-[#D4AF37]">Checklist de Conformité (8 Critères)</h4>
                  
                  {[
                    { key: 'legalNameMatches' as const, label: '1. Nom légal conforme aux pièces' },
                    { key: 'idDocumentValid' as const, label: '2. Pièce d\'identité lisible & non expirée' },
                    { key: 'selfieMatchesId' as const, label: '3. Selfie concorde avec la photo d\'identité' },
                    { key: 'rccmValidIfCompany' as const, label: '4. RCCM valide (si entreprise)' },
                    { key: 'paymentVerified' as const, label: '5. Virement confirmé & référence valide' },
                    { key: 'businessInfoConsistent' as const, label: '6. Incohérences décelées : Aucune' },
                    { key: 'noDuplicateRccm' as const, label: '7. Pas de doublon RCCM suspect' },
                    { key: 'termsAccepted' as const, label: '8. Conditions d\'engagement acceptées' },
                  ].map(item => (
                    <div 
                      key={item.key} 
                      onClick={() => toggleChecklist(item.key)}
                      className="flex items-center gap-2 cursor-pointer py-1 hover:text-[#D4AF37]"
                    >
                      {checklist[item.key] ? (
                        <CheckSquare className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Square className="w-4 h-4 text-gray-400" />
                      )}
                      <span className={checklist[item.key] ? "font-semibold" : "text-gray-400"}>{item.label}</span>
                    </div>
                  ))}
                </div>

                {/* Decision Reason & Notes */}
                <div className="space-y-2">
                  <label className="block font-bold text-gray-500 uppercase">Motif de Décision (Interne)</label>
                  <input 
                    type="text"
                    placeholder="Ex: Conforme aux règles d'immatriculation RCCM"
                    value={decisionReason}
                    onChange={(e) => setDecisionReason(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-gray-500 uppercase">Note / Instruction transmise à l'Utilisateur</label>
                  <textarea 
                    rows={2}
                    placeholder="Ex: Veuillez téléverser un recto plus net de votre pièce d'identité."
                    value={noteToUser}
                    onChange={(e) => setNoteToUser(e.target.value)}
                    className="w-full p-3 rounded-xl bg-white dark:bg-[#1A1F2E] border border-[#E5DFD5] dark:border-[#2A303C] text-xs resize-none"
                  />
                </div>

                {/* Review Buttons */}
                <div className="space-y-2 pt-2">
                  <button
                    onClick={() => handleReview('APPROVED')}
                    disabled={actionLoading}
                    className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-all cursor-pointer"
                  >
                    Approuver & Accorder la Certification
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleReview('NEEDS_INFO')}
                      disabled={actionLoading}
                      className="py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all cursor-pointer"
                    >
                      Demander Précisions
                    </button>
                    <button
                      onClick={() => handleReview('REJECTED')}
                      disabled={actionLoading}
                      className="py-2.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-all cursor-pointer"
                    >
                      Refuser Dossier
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
