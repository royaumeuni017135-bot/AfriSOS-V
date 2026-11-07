import React, { useState, useEffect } from 'react';
import { FileText, ArrowLeft, ShieldCheck } from 'lucide-react';
import { getLegalDocument, LegalDocument, DEFAULT_PRIVACY_CONTENT, DEFAULT_TERMS_CONTENT } from '../../services/legalDocumentsService';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { LegalTextRenderer } from '../common/LegalTextRenderer';
import { db, isFirestore } from '../../config/firebase';
import { doc, onSnapshot } from 'firebase/firestore';

interface LegalTextViewProps {
  onBack: () => void;
  initialTab?: 'privacy' | 'terms';
  onTabChange?: (tab: 'privacy' | 'terms') => void;
}

export const LegalTextView: React.FC<LegalTextViewProps> = ({ onBack, initialTab = 'privacy', onTabChange }) => {
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms'>(initialTab);
  const [privacyDoc, setPrivacyDoc] = useState<LegalDocument>(DEFAULT_PRIVACY_CONTENT);
  const [termsDoc, setTermsDoc] = useState<LegalDocument>(DEFAULT_TERMS_CONTENT);
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let unsubPrivacy = () => {};
    let unsubTerms = () => {};

    if (isFirestore(db)) {
      const privRef = doc(db, 'legalDocuments', 'privacy');
      unsubPrivacy = onSnapshot(privRef, (snap) => {
        if (snap.exists() && snap.data()?.published) {
          setPrivacyDoc(snap.data() as LegalDocument);
        } else {
          setPrivacyDoc(DEFAULT_PRIVACY_CONTENT);
        }
      }, () => setPrivacyDoc(DEFAULT_PRIVACY_CONTENT));

      const termsRef = doc(db, 'legalDocuments', 'terms');
      unsubTerms = onSnapshot(termsRef, (snap) => {
        if (snap.exists() && snap.data()?.published) {
          setTermsDoc(snap.data() as LegalDocument);
        } else {
          setTermsDoc(DEFAULT_TERMS_CONTENT);
        }
      }, () => setTermsDoc(DEFAULT_TERMS_CONTENT));
    } else {
      getLegalDocument('privacy').then(setPrivacyDoc).catch(() => setPrivacyDoc(DEFAULT_PRIVACY_CONTENT));
      getLegalDocument('terms').then(setTermsDoc).catch(() => setTermsDoc(DEFAULT_TERMS_CONTENT));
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

  const handleSelectTab = (tab: 'privacy' | 'terms') => {
    setActiveTab(tab);
    if (onTabChange) {
      onTabChange(tab);
    }
  };

  const currentDoc = activeTab === 'privacy' ? privacyDoc : termsDoc;

  return (
    <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#FBF9F4] dark:bg-[#050505] text-[#2B2723] dark:text-slate-200 flex flex-col pb-24">
      {/* Top Bar */}
      <div className="afrisos-safe-header sticky top-0 z-20 bg-white/95 dark:bg-[#0A0D14]/95 backdrop-blur-md border-b border-[#E5E0D5] dark:border-gray-800 px-[12px] py-[10px] flex items-center justify-between gap-[8px]">
        <button
          onClick={onBack}
          className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-[#FAF7F0] dark:bg-[#121620] text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white transition-all cursor-pointer text-[11px] leading-[14px] font-bold border border-[#E5E0D5] dark:border-gray-800 shrink-0"
        >
          <ArrowLeft className="w-[14px] h-[14px] shrink-0" />
          <span>Retour</span>
        </button>
        <div className="flex items-center gap-[8px] min-w-0">
          <FileText className="w-[16px] h-[16px] text-[#8A6A12] dark:text-[#D4AF37] shrink-0" />
          <h1 className="text-[16px] leading-[20px] font-bold font-serif text-[#171513] dark:text-white truncate">Textes Légaux & Réglementaires</h1>
        </div>
        <div className="w-[40px] shrink-0 hidden sm:block" />
      </div>

      {/* Tabs */}
      <div className="max-w-4xl w-full mx-auto p-3.5 sm:p-6 space-y-4 sm:space-y-6">
        <div className="flex items-center justify-center bg-white dark:bg-[#0A0D14] p-1.5 rounded-2xl border border-[#D4AF37]/30 dark:border-gray-800 shadow-md">
          <button
            onClick={() => handleSelectTab('privacy')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'privacy'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <span>Politique de Confidentialité</span>
          </button>
          <button
            onClick={() => handleSelectTab('terms')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'terms'
                ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <span>Conditions d'Utilisation</span>
          </button>
        </div>

        {/* Content Box */}
        <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 rounded-3xl p-4 sm:p-10 shadow-xl space-y-6">
          {loading ? (
            <div className="text-center py-16 text-[#57524D] dark:text-slate-400 text-sm animate-pulse">
              Chargement des textes légaux en temps réel...
            </div>
          ) : currentDoc ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-4">
                <h2 className="text-xl sm:text-2xl font-bold font-serif text-[#8A6A12] dark:text-[#D4AF37]">
                  {currentDoc.title}
                </h2>
                <span className="text-xs px-3 py-1 rounded-full bg-amber-500/10 dark:bg-amber-400/10 text-[#8A6A12] dark:text-[#D4AF37] border border-[#8A6A12]/30 dark:border-[#D4AF37]/30 font-semibold font-mono">
                  Version {currentDoc.version}
                </span>
              </div>
              <LegalTextRenderer content={currentDoc.content} contactSettings={contactSettings} />
            </div>
          ) : (
            <div className="text-center py-20 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-[#8A6A12] dark:text-[#D4AF37]">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="text-lg font-bold text-[#171513] dark:text-white">Texte bientôt disponible</p>
              <p className="text-xs text-[#57524D] dark:text-slate-400 max-w-sm mx-auto">
                Ce document légal est en cours de révision par la gouvernance et sera publié prochainement.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
