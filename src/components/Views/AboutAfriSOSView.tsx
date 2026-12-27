import React, { useEffect, useState } from 'react';
import {
  Info,
  Heart,
  Lock,
  MapPin,
  ShieldCheck,
  Users,
  AlertTriangle,
  MessageCircle,
  Mail,
  Clock,
  ChevronRight,
  Phone,
  Share2,
  Flag
} from 'lucide-react';
import {
  AppContactSettings,
  subscribeToContactSettings,
  getWhatsAppLink
} from '../../services/contactConfigService';
import { AboutPageSettings, subscribeToAboutSettings, normalizePhotoStyle, PHOTO_SIZE_PX, parseEmergencyNumbers } from '../../services/aboutPageService';
import { APP_VERSION, BUILD_TIME } from '../../config/appVersion';
import { FounderPhoto } from '../shared/FounderPhoto';
import { PageHeader } from '../Navigation/PageHeader';
import { NetworkBadge, type NetworkKind } from '../common/NetworkBadge';
import { getAuth } from 'firebase/auth';
import { downloadMyData } from '../../services/accountExportService';

interface AboutAfriSOSViewProps {
  onBack: () => void;
  onOpenLegal?: () => void;
  /** Ouvre la page d'aide dans l'application (problème, bug, idée) au lieu de WhatsApp. */
  onOpenFeedback?: () => void;
}

/**
 * Page « Qui est derrière AfriSOS » : présentation, engagements et contact.
 * Les coordonnées viennent de appSettings/contact (modifiable depuis l'espace Fondateur).
 * Le bloc « fondateur » n'apparaît que si le nom ou le message a été renseigné par le Fondateur.
 */
export const AboutAfriSOSView: React.FC<AboutAfriSOSViewProps> = ({ onBack, onOpenLegal, onOpenFeedback }) => {
  const [contact, setContact] = useState<AppContactSettings | null>(null);

  const [about, setAbout] = useState<AboutPageSettings | null>(null);
  const [exportState, setExportState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const canExport = (() => { try { return Boolean(getAuth().currentUser); } catch { return false; } })();
  const handleExport = async () => {
    setExportState('loading');
    try {
      await downloadMyData();
      setExportState('done');
    } catch {
      setExportState('error');
    }
  };
  const [photoBroken, setPhotoBroken] = useState(false);

  // Arrivée depuis Réglages « Vous voulez nous contacter ? » : on descend directement à la section contact.
  useEffect(() => {
    let wanted = false;
    try { wanted = sessionStorage.getItem('afrisos_about_scroll') === 'contact'; } catch { /* ignore */ }
    if (!wanted) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById('about-contact');
      if (el) {
        el.scrollIntoView({ block: 'start' });
        try { sessionStorage.removeItem('afrisos_about_scroll'); } catch { /* ignore */ }
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [contact, about]);

  useEffect(() => {
    const unsub = subscribeToContactSettings((data) => setContact(data));
    const unsubAbout = subscribeToAboutSettings((data) => setAbout(data));
    return () => {
      unsub();
      unsubAbout();
    };
  }, []);

  const founderName = String(about?.founderName ?? '').trim();
  const founderTitle = String(about?.founderTitle ?? '').trim();
  const founderMessage = String(about?.founderMessage ?? '').trim();
  const founderPhotoUrl = String(about?.founderPhotoUrl ?? '').trim();
  const photoStyle = normalizePhotoStyle(about?.photoStyle);
  const showPhoto = Boolean(founderPhotoUrl) && !photoBroken;
  const isSide = showPhoto && photoStyle.layout === 'side';
  const hasFounderBlock = Boolean(founderName || founderMessage || founderPhotoUrl);

  const whatsappLink = getWhatsAppLink(contact?.whatsapp, contact?.whatsappMessage);
  const email = String(contact?.email ?? '').trim();
  const hours = String(contact?.supportHours ?? '').trim();
  const facebookUrl = String(contact?.facebookUrl ?? '').trim();
  const tiktokUrl = String(contact?.tiktokUrl ?? '').trim();
  const phone = String(contact?.phone ?? '').trim();
  const instagramUrl = String(contact?.instagramUrl ?? '').trim();
  const waGroupUrl = String(contact?.whatsappGroupUrl ?? '').trim();
  const waChannelUrl = String(contact?.whatsappChannelUrl ?? '').trim();
  // Tous les réseaux disponibles, sur une seule ligne, logo seul (le nom reste pour les lecteurs d'écran)
  const networkLinks: Array<{ kind: NetworkKind; url: string; label: string }> = ([
    { kind: 'facebook', url: facebookUrl, label: 'Facebook' },
    { kind: 'instagram', url: instagramUrl, label: 'Instagram' },
    { kind: 'tiktok', url: tiktokUrl, label: 'TikTok' },
    { kind: 'wa-channel', url: waChannelUrl, label: 'Chaîne WhatsApp' },
    { kind: 'wa-group', url: waGroupUrl, label: 'Groupe WhatsApp' }
  ] as Array<{ kind: NetworkKind; url: string; label: string }>).filter((n) => /^https:\/\//i.test(n.url));
  const hasContact = Boolean(whatsappLink || phone || email || hours || networkLinks.length > 0);

  const emergencyList = about?.showEmergency === true ? parseEmergencyNumbers(typeof about?.emergencyNumbers === 'string' ? about.emergencyNumbers : undefined) : [];
  const shareLink = (() => {
    try {
      const url = typeof window !== 'undefined' ? window.location.origin : '';
      return `https://wa.me/?text=${encodeURIComponent(`Je te recommande AfriSOS, l'appli d'alertes et d'entraide de ton quartier : ${url}`)}`;
    } catch {
      return '';
    }
  })();
  const reportLink = getWhatsAppLink(contact?.whatsapp, 'Bonjour, je veux signaler un problème sur AfriSOS : ');
  const buildDate = (() => {
    const d = new Date(BUILD_TIME);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  })();

  const commitments = [
    {
      icon: <Lock className="w-4 h-4" />,
      title: 'Ton identité est protégée',
      text: "Les autres membres voient seulement ton pseudo. Ton nom, ton e-mail et ton téléphone ne leur sont jamais montrés."
    },
    {
      icon: <MapPin className="w-4 h-4" />,
      title: 'Tu gardes la main sur ta position',
      text: "Tu choisis quand la partager : lors d'un SOS, d'un partage en direct ou d'un signalement."
    },
    {
      icon: <ShieldCheck className="w-4 h-4" />,
      title: 'Nous ne vendons pas tes données',
      text: "Tes informations personnelles servent à faire fonctionner AfriSOS, pas à être revendues."
    },
    {
      icon: <Lock className="w-4 h-4" />,
      title: 'Tes données t’appartiennent',
      text: "Tu peux télécharger tes données ou supprimer ton compte quand tu veux, depuis ton Profil."
    },
    {
      icon: <Users className="w-4 h-4" />,
      title: 'La communauté et l’équipe veillent',
      text: "Un signalement peut être confirmé ou contesté par la communauté, et les contenus abusifs peuvent être retirés."
    }
  ];

  return (
    <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#FBF9F4] dark:bg-[#050505] text-[#2B2723] dark:text-slate-200 flex flex-col pb-24">
      {/* Entête partagé (même composant, même couleur or et même bouton Retour que Paramètres) */}
      <PageHeader
        title="Qui est derrière AfriSOS"
        subtitle="Présentation, engagements et contact"
        icon={Info}
        onBack={onBack}
        className="mx-0 mt-0 rounded-none mb-0"
      />

      <div className="max-w-3xl w-full mx-auto p-3.5 sm:p-6 space-y-4 sm:space-y-5">
        {/* Présentation */}
        <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 rounded-3xl p-5 sm:p-8 shadow-xl text-center space-y-3">
          <img
            src="/icons/icon-192.png"
            alt="AfriSOS"
            width={72}
            height={72}
            className="w-[72px] h-[72px] rounded-2xl mx-auto"
          />
          <h2 className="text-2xl font-black font-serif text-[#8A6A12] dark:text-[#D4AF37]">AfriSOS</h2>
          <p className="text-sm leading-relaxed text-[#57524D] dark:text-slate-300">
            AfriSOS aide les habitants à se protéger et à s'entraider : signaler un danger, alerter ses proches en cas de SOS,
            partager sa position en sécurité et rester informé de ce qui se passe dans son quartier. Conçue à Abidjan,
            elle est pensée pour fonctionner même quand le réseau est faible.
          </p>
        </div>

        {/* Qui est derrière */}
        <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 rounded-3xl p-5 sm:p-7 shadow-md space-y-3">
          <div className="flex items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
            <Heart className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
            <h3 className="text-sm font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
              L'équipe
            </h3>
          </div>
          {hasFounderBlock ? (
            <div className={isSide ? 'flex items-start gap-3 sm:gap-5' : 'space-y-2'}>
              {showPhoto && (
                <div
                  className={isSide ? 'shrink-0' : 'flex justify-center'}
                  style={isSide ? { width: photoStyle.size === 'full' ? '45%' : `min(${PHOTO_SIZE_PX[photoStyle.size]}px, 45%)` } : undefined}
                >
                  <FounderPhoto
                    url={founderPhotoUrl}
                    alt={founderName || 'Fondateur d’AfriSOS'}
                    style={isSide ? { ...photoStyle, size: 'full' } : photoStyle}
                    onError={() => setPhotoBroken(true)}
                  />
                </div>
              )}
              <div className="space-y-2 min-w-0 flex-1">
              {founderName && (
                <p className={`text-base font-bold text-[#171513] dark:text-white ${isSide ? 'text-left' : 'text-center'}`}>
                  {founderName}
                  {founderTitle && (
                    <span className="block text-xs font-semibold text-[#57524D] dark:text-slate-400">{founderTitle}</span>
                  )}
                </p>
              )}
              {founderMessage && (
                <p className="text-sm leading-relaxed text-[#57524D] dark:text-slate-300 whitespace-pre-line">
                  {founderMessage}
                </p>
              )}
              </div>
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-[#57524D] dark:text-slate-300">
              AfriSOS est un projet indépendant, porté par son fondateur avec l'aide de la communauté.
              Écris-nous : nous lisons chaque message.
            </p>
          )}
        </div>

        {/* Engagements */}
        <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 rounded-3xl p-5 sm:p-7 shadow-md space-y-3">
          <div className="flex items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
            <ShieldCheck className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
            <h3 className="text-sm font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
              Nos engagements
            </h3>
          </div>
          <ul className="space-y-3">
            {commitments.map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#8A6A12] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#171513] dark:text-white">{item.title}</p>
                  <p className="text-xs leading-relaxed text-[#57524D] dark:text-slate-400">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
          {canExport && (
            <div className="pt-1">
              <button
                type="button"
                data-testid="export-my-data-btn"
                onClick={handleExport}
                disabled={exportState === 'loading'}
                className="w-full py-2.5 px-3 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {exportState === 'loading' ? 'Préparation…' : 'Exporter mes données'}
              </button>
              {exportState === 'done' && <p className="text-[11px] text-green-700 dark:text-green-400 mt-1.5">Fichier téléchargé.</p>}
              {exportState === 'error' && <p className="text-[11px] text-red-600 mt-1.5">Export impossible pour le moment. Réessaie plus tard.</p>}
            </div>
          )}
        </div>

        {/* Limite du service */}
        <div className="rounded-3xl p-4 sm:p-5 bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm leading-relaxed text-[#57524D] dark:text-slate-300">
            <span className="font-bold text-[#171513] dark:text-white">Important : </span>
            AfriSOS ne remplace pas la police, les pompiers ou le SAMU. En cas d'urgence vitale,
            appelle d'abord les secours officiels.
          </p>
        </div>

        {/* Numéros d'urgence (activable par le Fondateur) */}
        {emergencyList.length > 0 && (
          <div data-testid="about-emergency" className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 rounded-3xl p-5 shadow-md space-y-3">
            <div className="flex items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
              <Phone className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
              <h3 className="text-sm font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">Numéros d'urgence</h3>
            </div>
            <ul className="space-y-2">
              {emergencyList.map((n) => (
                <li key={`${n.label}-${n.number}`}>
                  <a href={`tel:${n.number.replace(/\s/g, '')}`} className="flex items-center justify-between gap-3 px-3 py-3 min-h-[44px] rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-sm font-bold text-[#171513] dark:text-white">
                    <span>{n.label}</span>
                    <span className="text-[#8A6A12] dark:text-[#D4AF37]">{n.number}</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">AfriSOS complète les secours, elle ne les remplace pas.</p>
          </div>
        )}

        {/* Partager / Signaler (activables par le Fondateur) */}
        {((about?.showShare === true && shareLink) || (about?.showReport === true && (onOpenFeedback || reportLink))) && (
          <div className="grid gap-2 sm:grid-cols-2" data-testid="about-actions">
            {about?.showShare === true && shareLink && (
              <a href={shareLink} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] text-sm font-extrabold">
                <Share2 className="w-4 h-4" /> Partager AfriSOS sur WhatsApp
              </a>
            )}
            {about?.showReport === true && onOpenFeedback && (
              <button type="button" onClick={onOpenFeedback} data-testid="about-feedback-button" className="flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 text-[#171513] dark:text-white text-sm font-extrabold cursor-pointer">
                <Flag className="w-4 h-4" /> Vous avez un problème ou une idée ?
              </button>
            )}
            {about?.showReport === true && !onOpenFeedback && reportLink && (
              <a href={reportLink} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 text-[#171513] dark:text-white text-sm font-extrabold">
                <Flag className="w-4 h-4" /> Signaler un problème
              </a>
            )}
          </div>
        )}

        {/* Contact */}
        {hasContact && (
          <div id="about-contact" className="scroll-mt-20 bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 rounded-3xl p-5 sm:p-7 shadow-md space-y-3">
            <div className="flex items-center gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-2.5">
              <MessageCircle className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
              <h3 className="text-sm font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">
                Nous contacter
              </h3>
            </div>
            <div className="space-y-2">
              {whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm font-bold text-emerald-700 dark:text-emerald-400 min-h-[44px]"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Écrire sur WhatsApp</span>
                </a>
              )}
              {phone && (
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                  data-testid="about-phone"
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-sm font-bold text-[#171513] dark:text-white min-h-[44px]"
                >
                  <Phone className="w-4 h-4 shrink-0 text-[#8A6A12] dark:text-[#D4AF37]" />
                  <span>{phone}</span>
                </a>
              )}
              {email && (
                <a
                  href={`mailto:${email}`}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-sm font-bold text-[#171513] dark:text-white min-h-[44px] break-all"
                >
                  <Mail className="w-4 h-4 shrink-0 text-[#8A6A12] dark:text-[#D4AF37]" />
                  <span>{email}</span>
                </a>
              )}
              {hours && (
                <p className="flex items-center gap-2.5 px-1 text-xs text-[#57524D] dark:text-slate-400">
                  <Clock className="w-4 h-4 shrink-0 text-[#8A6A12] dark:text-[#D4AF37]" />
                  <span>{hours}</span>
                </p>
              )}
              {networkLinks.length > 0 && (
                <div
                  data-testid="about-network-row"
                  className="flex flex-nowrap items-center justify-center gap-3 pt-2 overflow-x-auto"
                >
                  {networkLinks.map((n) => (
                    <a
                      key={n.kind}
                      href={n.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={n.label}
                      title={n.label}
                      data-testid={`about-network-${n.kind}`}
                      className="shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                    >
                      <NetworkBadge kind={n.kind} size={44} iconUrl={contact?.networkIcons?.[n.kind]} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Textes légaux */}
        {onOpenLegal && (
          <button
            type="button"
            onClick={onOpenLegal}
            className="w-full p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 flex items-center justify-between text-left min-h-[52px] cursor-pointer"
          >
            <span className="text-sm font-bold text-[#171513] dark:text-white">
              Politique de confidentialité et conditions d'utilisation
            </span>
            <ChevronRight className="w-4 h-4 text-[#57524D] dark:text-slate-400 shrink-0" />
          </button>
        )}
        {about?.showVersion === true && (
          <p data-testid="about-version" className="text-center text-[11px] text-[#57524D] dark:text-slate-500">
            Version {APP_VERSION}{buildDate ? ` • mise à jour le ${buildDate}` : ''}
          </p>
        )}
      </div>
    </div>
  );
};

export default AboutAfriSOSView;
