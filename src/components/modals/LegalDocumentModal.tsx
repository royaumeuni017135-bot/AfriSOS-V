import React, { useState, useEffect } from 'react';
import { X, FileText } from 'lucide-react';
import { getLegalDocument, LegalDocument } from '../../services/legalDocumentsService';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { LegalTextRenderer } from '../common/LegalTextRenderer';

interface LegalDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  docId: 'privacy' | 'terms';
}

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  isOpen,
  onClose,
  docId
}) => {
  const [docData, setDocData] = useState<LegalDocument | null>(null);
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isOpen) {
      loadDoc();
      const unsub = subscribeToContactSettings((settings) => {
        setContactSettings(settings);
      });
      return () => {
        unsub();
      };
    }
  }, [isOpen, docId]);

  const loadDoc = async () => {
    setLoading(true);
    try {
      const data = await getLegalDocument(docId);
      setDocData(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-2xl bg-[#0A0A0A] light:bg-white text-[#171513] dark:text-white border border-gray-800 light:border-gray-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-800 light:border-gray-200 bg-slate-950 text-white">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-[#D4AF37]/10 border border-[#D4AF37]/30 rounded-xl text-[#D4AF37]">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                {docData?.title || (docId === 'privacy' ? 'Politique de Confidentialité' : "Conditions d'Utilisation")}
              </h2>
              {docData && (
                <p className="text-xs text-slate-400">
                  Version {docData.version} • Mise à jour le {new Date(docData.updatedAt).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#0A0A0A] dark:bg-[#0A0A0A] text-slate-200">
          {loading ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              Chargement du document légal...
            </div>
          ) : docData ? (
            <LegalTextRenderer content={docData.content} contactSettings={contactSettings} />
          ) : (
            <div className="text-center py-12 text-slate-400 text-sm">
              Document non disponible.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-gray-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#c29f30] text-slate-950 font-bold text-xs sm:text-sm transition-all cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
