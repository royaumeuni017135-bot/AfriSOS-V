import React, { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { SentinelleUser } from '../types';
import { 
  getPublishedLegalDocument, 
  acceptLegalConsent 
} from '../services/legalDocumentsService';

const ackKey = (uid: string) => `afrisos_legal_ack_${uid}`;
const readAck = (uid: string) => { try { const raw = localStorage.getItem(ackKey(uid)); return raw ? JSON.parse(raw) : null; } catch { return null; } };
const writeAck = (uid: string, privacy: number, terms: number) => { try { localStorage.setItem(ackKey(uid), JSON.stringify({ privacy, terms })); } catch {} };

// Variable en mémoire pour fermer l'avis pour toute la session en cas d'erreur ou de statut 409
let sessionConsentDismissed = false;

interface LegalConsentBannerProps {
  isGuest: boolean;
  user: SentinelleUser | null;
  firebaseUser: any;
  onOpenLegal: () => void;
  showToast: (msg: string) => void;
  refreshUserProfile: () => Promise<void>;
}

export const LegalConsentBanner: React.FC<LegalConsentBannerProps> = ({
  isGuest,
  user,
  firebaseUser,
  onOpenLegal,
  showToast,
  refreshUserProfile
}) => {
  const [visible, setVisible] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [publishedVersions, setPublishedVersions] = useState<{ privacy: number; terms: number } | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function evaluateConsentRequirement() {
      // 1. Garde : invité, non connecté, ou déjà fermé pour cette session
      if (isGuest || !user || !firebaseUser || sessionConsentDismissed) {
        if (isMounted) setVisible(false);
        return;
      }

      try {
        // 2. Lecture des documents publiés via legalDocumentsService
        const [privacyDoc, termsDoc] = await Promise.all([
          getPublishedLegalDocument('privacy'),
          getPublishedLegalDocument('terms')
        ]);

        // Ne s'affiche QUE si legalDocuments/privacy ET legalDocuments/terms existent avec published == true
        if (!privacyDoc || !termsDoc || privacyDoc.published !== true || termsDoc.published !== true) {
          if (isMounted) setVisible(false);
          return;
        }

        // 3. Comparaison avec les versions acceptées par l'utilisateur
        let userPrivacyVer = typeof user.privacyVersion === 'number' ? user.privacyVersion : 0;
        let userTermsVer = typeof user.termsVersion === 'number' ? user.termsVersion : 0;
        // Lecture directe du profil (évite un état local périmé juste après la connexion)
        try {
          if (db) {
            const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
            if (snap.exists()) {
              const d: any = snap.data();
              if (typeof d.privacyVersion === 'number') userPrivacyVer = Math.max(userPrivacyVer, d.privacyVersion);
              if (typeof d.termsVersion === 'number') userTermsVer = Math.max(userTermsVer, d.termsVersion);
            }
          }
        } catch { /* on garde les valeurs locales */ }
        const ack = readAck(firebaseUser.uid);
        if (ack) {
          userPrivacyVer = Math.max(userPrivacyVer, Number(ack.privacy) || 0);
          userTermsVer = Math.max(userTermsVer, Number(ack.terms) || 0);
        }
        if (isMounted) setPublishedVersions({ privacy: privacyDoc.version, terms: termsDoc.version });
        console.log('[LegalConsentBanner] versions', { userPrivacyVer, userTermsVer, publishedPrivacy: privacyDoc.version, publishedTerms: termsDoc.version });

        // Afficher seulement si privacyVersion ou termsVersion absentes ou inférieures
        const needsConsent = userPrivacyVer < privacyDoc.version || userTermsVer < termsDoc.version;
        if (isMounted) {
          setVisible(needsConsent);
        }
      } catch (err) {
        console.warn('[LegalConsentBanner] Erreur vérification textes légaux:', err);
        if (isMounted) setVisible(false);
      }
    }

    evaluateConsentRequirement();

    return () => {
      isMounted = false;
    };
  }, [isGuest, user?.privacyVersion, user?.termsVersion, firebaseUser, user?.id]);

  if (!visible || sessionConsentDismissed) {
    return null;
  }

  const handleAccept = async () => {
    // Garde : un seul appel à la fois
    if (isSubmitting || !firebaseUser) return;
    setIsSubmitting(true);

    try {
      await acceptLegalConsent(firebaseUser);
      if (publishedVersions) writeAck(firebaseUser.uid, publishedVersions.privacy, publishedVersions.terms);
      // Rechargement immédiat du profil utilisateur pour faire disparaître l'avis définitivement
      await refreshUserProfile();
      setVisible(false);
    } catch (err: any) {
      console.warn('[LegalConsentBanner] Erreur consentement (409 ou indisponibilité):', err);
      // Sur 409 ou erreur : message court et fermeture pour cette session en mémoire sans réessai
      sessionConsentDismissed = true;
      setVisible(false);
      showToast('Les textes légaux ne sont pas encore disponibles');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed bottom-6 left-4 right-4 z-50 max-w-lg mx-auto bg-white/95 dark:bg-slate-900/95 border border-[#D4AF37] rounded-2xl p-4 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4 text-slate-900 dark:text-white animate-in slide-in-from-bottom duration-300">
      <div className="space-y-1 text-center sm:text-left">
        <p className="text-xs font-bold text-[#D4AF37]">Mise à jour des textes légaux</p>
        <p className="text-[11px] text-slate-700 dark:text-gray-200">
          Veuillez prendre connaissance de notre Politique de confidentialité et de nos Conditions d'utilisation mises à jour.
        </p>
      </div>
      <div className="flex items-center space-x-2 shrink-0">
        <button
          onClick={onOpenLegal}
          className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-xs font-bold text-slate-800 dark:text-gray-200 cursor-pointer"
        >
          Consulter
        </button>
        <button
          disabled={isSubmitting}
          onClick={handleAccept}
          className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#c29f30] text-xs font-black text-slate-950 cursor-pointer shadow-md disabled:opacity-50"
        >
          {isSubmitting ? 'Enregistrement...' : "J'accepte"}
        </button>
      </div>
    </div>
  );
};
