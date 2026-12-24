import React, { useState, useEffect } from 'react';
import { PageHeader } from '../Navigation/PageHeader';
import { FileText, ShieldCheck } from 'lucide-react';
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
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms' | 'coins'>(initialTab);
  const [privacyDoc, setPrivacyDoc] = useState<LegalDocument>(DEFAULT_PRIVACY_CONTENT);
  const [termsDoc, setTermsDoc] = useState<LegalDocument>(DEFAULT_TERMS_CONTENT);
  // Texte des jetons : visible seulement une fois publié par le Fondateur
  const [coinsDoc, setCoinsDoc] = useState<LegalDocument | null>(null);
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let unsubPrivacy = () => {};
    let unsubTerms = () => {};
    let unsubCoins = () => {};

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

      unsubCoins = onSnapshot(doc(db, 'legalDocuments', 'coins'), (snap) => {
        setCoinsDoc(snap.exists() && snap.data()?.published ? (snap.data() as LegalDocument) : null);
      }, () => setCoinsDoc(null));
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
      unsubCoins();
      unsubContact();
    };
  }, []);

  const handleSelectTab = (tab: 'privacy' | 'terms' | 'coins') => {
    setActiveTab(tab);
    if (onTabChange && tab !== 'coins') {
      onTabChange(tab);
    }
  };

  const currentDoc = activeTab === 'coins' ? (coinsDoc || termsDoc) : activeTab === 'privacy' ? privacyDoc : termsDoc;

  return (
    <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#FBF9F4] dark:bg-[#050505] text-[#2B2723] dark:text-slate-200 flex flex-col pb-40">
      <PageHeader
        title="Textes Légaux & Réglementaires"
        subtitle="Conditions, confidentialité & cadre légal"
        icon={FileText}
        onBack={onBack}
        className="mx-0"
      />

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
          {coinsDoc && (
            <button
              data-testid="legal-tab-coins"
              onClick={() => handleSelectTab('coins')}
              className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === 'coins'
                  ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                  : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
              }`}
            >
              <span>Jetons</span>
            </button>
          )}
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
