import React, { useState, useEffect } from 'react';
import { FileText, ArrowLeft, ShieldCheck } from 'lucide-react';
import { getLegalDocument, LegalDocument } from '../../services/legalDocumentsService';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { LegalTextRenderer } from '../common/LegalTextRenderer';
import { db, isFirestore } from '../../config/firebase';
import { doc, onSnapshot } from 'firebase/firestore';

interface LegalTextViewProps {
  onBack: () => void;
  initialTab?: 'privacy' | 'terms';
}

export const LegalTextView: React.FC<LegalTextViewProps> = ({ onBack, initialTab = 'privacy' }) => {
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms'>(initialTab);
  const [privacyDoc, setPrivacyDoc] = useState<LegalDocument | null>(null);
  const [termsDoc, setTermsDoc] = useState<LegalDocument | null>(null);
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubPrivacy = () => {};
    let unsubTerms = () => {};

    if (isFirestore(db)) {
      const privRef = doc(db, 'legalDocuments', 'privacy');
      unsubPrivacy = onSnapshot(privRef, (snap) => {
        if (snap.exists() && snap.data()?.published) {
          setPrivacyDoc(snap.data() as LegalDocument);
        } else {
          setPrivacyDoc(null);
        }
      }, () => setPrivacyDoc(null));

      const termsRef = doc(db, 'legalDocuments', 'terms');
      unsubTerms = onSnapshot(termsRef, (snap) => {
        if (snap.exists() && snap.data()?.published) {
          setTermsDoc(snap.data() as LegalDocument);
        } else {
          setTermsDoc(null);
        }
      }, () => setTermsDoc(null));
    } else {
      getLegalDocument('privacy').then(setPrivacyDoc);
      getLegalDocument('terms').then(setTermsDoc);
    }

    const unsubContact = subscribeToContactSettings((settings) => {
      setContactSettings(settings);
    });

    setLoading(false);

    return () => {
      unsubPrivacy();
      unsubTerms();
      unsubContact();
    };
  }, []);

  const currentDoc = activeTab === 'privacy' ? privacyDoc : termsDoc;

  return (
    <div className="min-h-screen bg-[#0A0A0A] light:bg-[#FAF7F0] text-white light:text-[#171513] flex flex-col pb-24">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 bg-slate-950/90 light:bg-white/90 backdrop-blur-md border-b border-gray-800 light:border-gray-200 px-4 py-4 flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-gray-800 light:bg-gray-100 text-gray-300 light:text-gray-700 hover:bg-gray-700 transition-all cursor-pointer text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour</span>
        </button>
        <div className="flex items-center space-x-2">
          <FileText className="w-5 h-5 text-[#D4AF37]" />
          <h1 className="text-base font-bold">Textes Légaux & Réglementaires</h1>
        </div>
        <div className="w-16" />
      </div>

      {/* Tabs */}
      <div className="max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex items-center justify-center bg-slate-900/80 light:bg-white p-1.5 rounded-2xl border border-gray-800 light:border-gray-200 shadow-lg">
          <button
            onClick={() => setActiveTab('privacy')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'privacy'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-gray-400 hover:text-white light:hover:text-black'
            }`}
          >
            <span>Politique de Confidentialité</span>
          </button>
          <button
            onClick={() => setActiveTab('terms')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'terms'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-gray-400 hover:text-white light:hover:text-black'
            }`}
          >
            <span>Conditions d'Utilisation</span>
          </button>
        </div>

        {/* Content Box */}
        <div className="bg-slate-900/90 light:bg-white border border-gray-800 light:border-gray-200 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-6">
          {loading ? (
            <div className="text-center py-16 text-gray-400 text-sm animate-pulse">
              Chargement des textes légaux en temps réel...
            </div>
          ) : currentDoc && currentDoc.published ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-4">
                <h2 className="text-xl sm:text-2xl font-bold text-[#D4AF37]">
                  {currentDoc.title}
                </h2>
                <span className="text-xs px-3 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 font-medium">
                  Version {currentDoc.version}
                </span>
              </div>
              <LegalTextRenderer content={currentDoc.content} contactSettings={contactSettings} />
            </div>
          ) : (
            <div className="text-center py-20 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-[#D4AF37]">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="text-lg font-bold text-gray-200 light:text-gray-800">Texte bientôt disponible</p>
              <p className="text-xs text-gray-400 max-w-sm mx-auto">
                Ce document légal est en cours de révision par la gouvernance et sera publié prochainement.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
