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
  // Après « Consulter » : le pop-up se réduit à une fine barre collée en bas, pour ne plus cacher le texte
  const [compact, setCompact] = useState<boolean>(false);
  const [publishedVersions, setPublishedVersions] = useState<{ privacy: number; terms: number } | null>(null);

  // Dit au tutoriel de bienvenue s'il doit attendre : 'pending' = politique à accepter, 'ok' = rien à accepter
  const publishConsent = (state: 'pending' | 'ok') => {
    try { (window as any).__afrisosConsent = state; window.dispatchEvent(new Event('afrisos_consent_changed')); } catch { /* ignore */ }
  };

  useEffect(() => {
    let isMounted = true;

    async function evaluateConsentRequirement() {
      // 1. Garde : invité, non connecté, ou déjà fermé pour cette session
      if (isGuest || !user || !firebaseUser || sessionConsentDismissed) {
        if (isMounted) setVisible(false);
        publishConsent('ok');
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
          publishConsent(needsConsent ? 'pending' : 'ok');
        }
      } catch (err) {
        console.warn('[LegalConsentBanner] Erreur vérification textes légaux:', err);
        if (isMounted) setVisible(false);
        publishConsent('ok');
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
      publishConsent('ok');
    } catch (err: any) {
      console.warn('[LegalConsentBanner] Erreur consentement (409 ou indisponibilité):', err);
      // Sur 409 ou erreur : message court et fermeture pour cette session en mémoire sans réessai
      sessionConsentDismissed = true;
      setVisible(false);
      publishConsent('ok');
      showToast('Les textes légaux ne sont pas encore disponibles');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (compact) {
    return (
      <div
        role="dialog"
        aria-label="Mise à jour des textes légaux"
        data-testid="legal-banner-compact"
        className="fixed left-1/2 -translate-x-1/2 z-50 w-[min(92vw,300px)] bg-white/95 dark:bg-slate-900/95 border border-[#D4AF37] rounded-full pl-4 pr-1.5 py-1 shadow-2xl backdrop-blur-md flex items-center gap-2"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' }}
      >
        <button type="button" onClick={onOpenLegal} className="flex-1 min-w-0 text-left text-[11px] font-bold text-slate-700 dark:text-gray-200 truncate cursor-pointer">
          Textes légaux mis à jour
        </button>
        <button
          disabled={isSubmitting}
          onClick={handleAccept}
          className="min-h-[40px] px-4 rounded-full bg-[#D4AF37] hover:bg-[#c29f30] text-xs font-black text-slate-950 cursor-pointer shadow-md disabled:opacity-50"
        >
          {isSubmitting ? 'Envoi…' : "J'accepte"}
        </button>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Mise à jour des textes légaux"
      className="fixed left-1/2 -translate-x-1/2 z-50 w-[min(92vw,300px)] bg-white/95 dark:bg-slate-900/95 border border-[#D4AF37] rounded-2xl p-3 shadow-2xl backdrop-blur-md flex flex-col gap-2.5"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 88px)' }}
    >
      <div className="space-y-1 text-center">
        <p className="text-xs font-bold text-[#D4AF37]">Mise à jour des textes légaux</p>
        <p className="text-[11px] leading-snug text-slate-700 dark:text-gray-200">
          Nos Conditions d'utilisation et notre Politique de confidentialité ont changé.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => { setCompact(true); onOpenLegal(); }}
          className="min-h-[40px] px-2 rounded-xl bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-xs font-bold text-slate-800 dark:text-gray-200 cursor-pointer"
        >
          Consulter
        </button>
        <button
          disabled={isSubmitting}
          onClick={handleAccept}
          className="min-h-[40px] px-2 rounded-xl bg-[#D4AF37] hover:bg-[#c29f30] text-xs font-black text-slate-950 cursor-pointer shadow-md disabled:opacity-50"
        >
          {isSubmitting ? 'Envoi…' : "J'accepte"}
        </button>
      </div>
    </div>
  );
};
