import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  HelpCircle, 
  Search, 
  MessageSquare, 
  User, 
  ShieldCheck, 
  AlertTriangle, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  Clock, 
  CheckCircle2, 
  CreditCard,
  Bell,
  Smartphone,
  Lock,
  MapPin,
  Navigation,
  Wallet,
  Briefcase,
  Globe,
  Share2,
  ExternalLink
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, isFirestore } from '../../config/firebase';
import { SentinelleUser } from '../../types';
import { useSubFeature, useModuleRegistry } from '../../context/ModuleRegistryContext';
import { PageHeader } from '../Navigation/PageHeader';
import { subscribeToContactSettings, AppContactSettings, getWhatsAppLink } from '../../services/contactConfigService';
import { subscribeToFaqSettings, FAQCategoryData, INITIAL_FAQ_DATA } from '../../services/faqConfigService';

interface HelpSupportViewProps {
  onBack: () => void;
  user: SentinelleUser;
  onOpenSupportChat: () => void;
  onOpenLegalTexts?: () => void;
}

export interface FAQItem {
  question: string;
  answer: string;
  keywords?: string[];
}

export interface FAQCategory {
  id: string;
  title: string;
  icon: React.ReactNode;
  description: string;
  items: FAQItem[];
}

export interface FaqEntryDoc {
  id: string;
  categoryId: string;
  question: string;
  answer: string;
  active: boolean;
  order?: number;
  moduleKey?: string;
  originalQuestion?: string;
  originalAnswer?: string;
  updatedAt?: any;
  updatedBy?: string;
  keywords?: string[];
}

const CATEGORY_INFO_MAP: Record<string, { title: string; description: string; defaultOrder: number }> = {
  signalement_sos: { title: '🚨 Signalements & SOS', description: 'Urgences, alertes communautaires & boutons SOS', defaultOrder: 1 },
  carte: { title: '🗺️ Carte & Radars', description: 'Incidents temps réel, zones de vigilance & filtres', defaultOrder: 2 },
  trajet: { title: '🛡️ Protection de Trajet', description: 'Accompagnement intelligent, checkpoints & déviations', defaultOrder: 3 },
  notifications: { title: '🔔 Alertes & Notifications', description: 'Canaux d’alerte, push, sonneries & périmètre', defaultOrder: 4 },
  wallet: { title: '💳 Wallet & Portefeuille', description: 'Recharges Mobile Money, retraits & commissions', defaultOrder: 5 },
  compte: { title: '👤 Compte & Profil', description: 'Connexion Google, identité, score de confiance & profil', defaultOrder: 6 },
  business: { title: '💼 Abonnements & Espace Pro', description: 'Flottes, convois, surveillance d’entreprises et formules business', defaultOrder: 7 },
  pro: { title: '💼 Abonnements & Espace Pro', description: 'Flottes, convois, surveillance d’entreprises et formules business', defaultOrder: 7 },
  sentinelle: { title: '🛰️ Réseau Sentinelle & Badges', description: 'Score de confiance, points de vigilance & statut Sentinelle Officielle', defaultOrder: 8 },
  securite: { title: '🔒 Sécurité & Confidentialité', description: 'Protection des données et protocoles de chiffrement', defaultOrder: 9 },
  pwa: { title: '📱 Application & Installation PWA', description: 'Installation sur mobile, mode hors ligne et mises à jour', defaultOrder: 10 },
  assistance: { title: '🎧 Assistance & Support', description: 'Canal direct et sécurisé avec l’équipe officielle AfriSOS', defaultOrder: 11 },
};

export const HelpSupportView: React.FC<HelpSupportViewProps> = ({
  onBack,
  user,
  onOpenSupportChat,
  onOpenLegalTexts
}) => {
  const faqSub = useSubFeature('support_faq');
  const ticketSub = useSubFeature('support_ticket');
  const chatLinkSub = useSubFeature('support_chat');
  const { modules, getModule } = useModuleRegistry();

  const [searchQuery, setSearchQuery] = useState('');
  const [openItemKey, setOpenItemKey] = useState<string | null>('signalement_sos-0');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);

  // Écoute temps réel des paramètres de contact officiels
  useEffect(() => {
    const unsub = subscribeToContactSettings((data) => {
      setContactSettings(data);
    });
    return () => unsub();
  }, []);

  // Écoute temps réel de faqEntries (actives uniquement) + repli sur appSettings/faq
  const [faqEntries, setFaqEntries] = useState<FaqEntryDoc[]>([]);
  const [appSettingsCategories, setAppSettingsCategories] = useState<FAQCategoryData[]>(INITIAL_FAQ_DATA);
  const [loadingFaq, setLoadingFaq] = useState(true);

  // Synchronisation en temps réel avec appSettings/faq (géré par le Fondateur)
  useEffect(() => {
    const unsub = subscribeToFaqSettings((cats) => {
      if (Array.isArray(cats) && cats.length > 0) {
        setAppSettingsCategories(cats);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isFirestore(db)) {
      setLoadingFaq(false);
      return;
    }

    const q = query(collection(db, 'faqEntries'), where('active', '==', true));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const entries: FaqEntryDoc[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          entries.push({
            id: docSnap.id,
            categoryId: data.categoryId || 'assistance',
            question: data.question || '',
            answer: data.answer || '',
            active: data.active === true,
            order: typeof data.order === 'number' ? data.order : 0,
            moduleKey: data.moduleKey || '',
            originalQuestion: data.originalQuestion,
            originalAnswer: data.originalAnswer,
            updatedAt: data.updatedAt,
            updatedBy: data.updatedBy,
            keywords: Array.isArray(data.keywords) ? data.keywords : []
          });
        });
        setFaqEntries(entries);
        setLoadingFaq(false);
      },
      (error) => {
        console.warn('[HelpSupportView] Erreur lecture faqEntries en temps réel:', error);
        setFaqEntries([]);
        setLoadingFaq(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const getAvailabilityBadge = () => {
    const mode = contactSettings?.availabilityMode || 'ONLINE';
    switch (mode) {
      case 'ONLINE':
        return {
          label: 'En ligne',
          classes: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500 animate-pulse'
        };
      case 'REPLY_WITHIN_24H':
        return {
          label: 'Réponse sous 24 h',
          classes: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
          dot: 'bg-amber-500'
        };
      case 'OFFLINE':
      default:
        return {
          label: 'Hors ligne',
          classes: 'bg-stone-500/15 text-stone-500 dark:text-stone-400 border-stone-500/30',
          dot: 'bg-stone-500'
        };
    }
  };

  const hasAnyContact = Boolean(
    contactSettings && (
      contactSettings.email ||
      contactSettings.phone ||
      contactSettings.whatsapp ||
      contactSettings.supportHours
    )
  );

  const getCategoryIcon = (catId: string) => {
    switch (catId) {
      case 'signalement_sos':
        return <AlertTriangle className="w-4 h-4 text-amber-500" />;
      case 'carte':
        return <MapPin className="w-4 h-4 text-emerald-500" />;
      case 'trajet':
        return <Navigation className="w-4 h-4 text-blue-500" />;
      case 'notifications':
        return <Bell className="w-4 h-4 text-purple-500" />;
      case 'wallet':
        return <Wallet className="w-4 h-4 text-[#D4AF37]" />;
      case 'compte':
        return <User className="w-4 h-4 text-[#D4AF37]" />;
      case 'securite':
        return <Lock className="w-4 h-4 text-rose-500" />;
      case 'pwa':
        return <Smartphone className="w-4 h-4 text-cyan-500" />;
      case 'pro':
      case 'business':
        return <Briefcase className="w-4 h-4 text-indigo-500" />;
      case 'sentinelle':
        return <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />;
      case 'assistance':
      default:
        return <MessageSquare className="w-4 h-4 text-[#D4AF37]" />;
    }
  };

  // Filtrage citoyen : actives + non masquées par leur module lié (systemModules.status === 'ACTIVE')
  const activeAndVisibleEntries = useMemo(() => {
    // Si la collection faqEntries contient des articles, on l'utilise en priorité
    if (faqEntries.length > 0) {
      return faqEntries.filter((entry) => {
        if (!entry.active) return false;
        if (entry.moduleKey && entry.moduleKey.trim()) {
          const key = entry.moduleKey.trim();
          const mod = getModule(key) || modules[key];
          // Si le module n'est pas ACTIVE dans systemModules, la question est masquée aux citoyens
          if (mod && mod.status !== 'ACTIVE') {
            return false;
          }
        }
        return true;
      });
    }

    // Sinon, repli transparent et immédiat sur appSettings/faq et INITIAL_FAQ_DATA (garantit que la FAQ n'est jamais vide)
    const fallbackEntries: FaqEntryDoc[] = [];
    appSettingsCategories.forEach((cat, catIdx) => {
      (cat.items || []).forEach((item, itemIdx) => {
        fallbackEntries.push({
          id: item.id || `faq_${cat.id}_${itemIdx}`,
          categoryId: cat.id || 'assistance',
          question: item.question,
          answer: item.answer,
          active: true,
          order: catIdx * 100 + itemIdx,
          keywords: item.keywords || []
        });
      });
    });

    return fallbackEntries;
  }, [faqEntries, appSettingsCategories, modules, getModule]);

  // Construction des catégories groupées, triées et avec catégories vides cachées
  const faqCategories: FAQCategory[] = useMemo(() => {
    const categoryMap = new Map<string, FaqEntryDoc[]>();
    activeAndVisibleEntries.forEach((entry) => {
      const catId = entry.categoryId || 'assistance';
      if (!categoryMap.has(catId)) {
        categoryMap.set(catId, []);
      }
      categoryMap.get(catId)!.push(entry);
    });

    const catKeys = Array.from(categoryMap.keys());
    catKeys.sort((a, b) => {
      const ordA = CATEGORY_INFO_MAP[a]?.defaultOrder ?? 99;
      const ordB = CATEGORY_INFO_MAP[b]?.defaultOrder ?? 99;
      return ordA - ordB;
    });

    const categories: FAQCategory[] = [];

    for (const catId of catKeys) {
      const items = categoryMap.get(catId) || [];
      // Tri par champ order
      items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      // Catégorie sans question active : cachée
      if (items.length === 0) continue;

      const meta = CATEGORY_INFO_MAP[catId] || {
        title: catId.charAt(0).toUpperCase() + catId.slice(1),
        description: 'Questions et réponses',
        defaultOrder: 99
      };

      categories.push({
        id: catId,
        title: meta.title,
        icon: getCategoryIcon(catId),
        description: meta.description,
        items: items.map((item) => ({
          question: item.question,
          answer: (catId === 'assistance' && item.question.includes('horaires') && contactSettings?.supportHours)
            ? `Les plages d’assistance sont les suivantes : ${contactSettings.supportHours}. Le délai de réponse varie selon le mode affiché (en ligne ou réponse sous 24 h).`
            : item.answer,
          keywords: item.keywords
        }))
      });
    }

    return categories;
  }, [activeAndVisibleEntries, contactSettings?.supportHours]);

  // Compteur total recalculé
  const totalQuestionsCount = useMemo(() => {
    return faqCategories.reduce((sum, cat) => sum + cat.items.length, 0);
  }, [faqCategories]);

  // Si la catégorie sélectionnée n'existe plus, revenir à 'all'
  useEffect(() => {
    if (selectedCategory !== 'all' && !faqCategories.some(c => c.id === selectedCategory)) {
      setSelectedCategory('all');
    }
  }, [faqCategories, selectedCategory]);

  const filteredCategories = useMemo(() => {
    return faqCategories.map(cat => {
      if (selectedCategory !== 'all' && cat.id !== selectedCategory) {
        return { ...cat, items: [] };
      }
      if (!searchQuery.trim()) return cat;
      const queryStr = searchQuery.toLowerCase().trim();
      const matchingItems = cat.items.filter(item => {
        const matchQ = item.question.toLowerCase().includes(queryStr);
        const matchA = item.answer.toLowerCase().includes(queryStr);
        const matchKw = item.keywords?.some(kw => 
          kw.toLowerCase().includes(queryStr) || queryStr.includes(kw.toLowerCase())
        );
        return matchQ || matchA || matchKw;
      });
      return {
        ...cat,
        items: matchingItems
      };
    }).filter(cat => cat.items.length > 0);
  }, [faqCategories, selectedCategory, searchQuery]);

  const toggleItem = (key: string) => {
    setOpenItemKey(openItemKey === key ? null : key);
  };

  return (
    <div className="w-full max-w-2xl mx-auto pb-28 space-y-5 animate-in fade-in duration-200 text-[#171513] dark:text-[#F5F1E6]">
      
      {/* 1. Top Bar Partagée */}
      <PageHeader
        title="Aide & Assistance (FAQ)"
        subtitle="Base de connaissances & réponses certifiées AfriSOS"
        icon={HelpCircle}
        onBack={onBack}
        rightAction={
          chatLinkSub.visible ? (
            <button
              onClick={onOpenSupportChat}
              className="px-3 py-1.5 rounded-xl bg-[var(--gold)] text-black font-extrabold text-xs flex items-center gap-1.5 hover:brightness-110 transition-all shadow-xs shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Support</span>
            </button>
          ) : undefined
        }
      />

      {/* 2. Primary CTA Banner for Human Support Chat */}
      {chatLinkSub.visible && (
        (() => {
          const isComingSoon = chatLinkSub.module?.status === 'COMING_SOON' || !chatLinkSub.active;
          const waLink = getWhatsAppLink(contactSettings?.whatsapp, contactSettings?.whatsappMessage);
          const hasWhatsApp = Boolean(waLink);

          return (
            <div className="p-4 rounded-3xl bg-gradient-to-br from-[#FAF7F0] via-white to-[#F5F1E6] dark:from-[#1C160B] dark:via-[#0F0D09] dark:to-[#0A0A0A] border border-[#D4AF37]/40 shadow-xs space-y-3">
              {isComingSoon && (
                <div className="p-2 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>Le chat d'assistance arrive bientôt. En attendant, écrivez-nous sur WhatsApp.</span>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-[#171513] dark:text-white flex items-center gap-2">
                      <span>Assistance Citoyenne</span>
                    </h2>
                    <p className="text-xs text-[#6B6661] dark:text-gray-400">
                      Une équipe humaine à votre écoute pour vous orienter et résoudre vos blocages.
                    </p>
                  </div>
                </div>

                {/* Badge disponibilité dynamique */}
                {(() => {
                  const badge = getAvailabilityBadge();
                  return (
                    <div className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold border flex items-center gap-1.5 shrink-0 ${badge.classes}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                      <span>{badge.label}</span>
                    </div>
                  );
                })()}
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {/* Bouton Chat In-App */}
                <button
                  onClick={onOpenSupportChat}
                  disabled={isComingSoon}
                  className={`w-full py-2.5 px-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    isComingSoon
                      ? 'bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed border border-gray-200 dark:border-gray-700'
                      : 'bg-[#D4AF37] hover:bg-[#b8952b] text-black shadow-xs'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{isComingSoon ? 'Chat Bientôt Disponible' : 'Démarrer une conversation'}</span>
                </button>

                {/* Bouton WhatsApp Officiel */}
                {hasWhatsApp && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#128C7E] dark:text-[#25D366] border border-[#25D366]/30 transition-all cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Écrire sur WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          );
        })()
      )}

      {/* Official Contact Details Card */}
      {hasAnyContact && contactSettings && (
        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
              Coordonnées Officielles & Réseaux
            </span>
            {contactSettings.supportHours && (
              <span className="text-[10px] font-mono text-[#D4AF37] flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>{contactSettings.supportHours}</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {contactSettings.email && (
              <a 
                href={`mailto:${contactSettings.email}`}
                className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-xs font-bold text-[#171513] dark:text-white flex items-center justify-between group transition-all cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="text-base shrink-0">✉️</span>
                  <span className="truncate">{contactSettings.email}</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] shrink-0 ml-1" />
              </a>
            )}

            {contactSettings.phone && (
              <a 
                href={`tel:${contactSettings.phone}`}
                className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-xs font-bold text-[#171513] dark:text-white flex items-center justify-between group transition-all cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="text-base shrink-0">📞</span>
                  <span className="truncate">{contactSettings.phone}</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] shrink-0 ml-1" />
              </a>
            )}

            {contactSettings.facebookUrl && (
              <a
                href={contactSettings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-xs font-bold text-[#171513] dark:text-white flex items-center justify-between group transition-all cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2 truncate">
                  <Globe className="w-4 h-4 text-blue-500 shrink-0" />
                  <span className="truncate">Facebook Officiel</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] shrink-0 ml-1" />
              </a>
            )}

            {contactSettings.tiktokUrl && (
              <a
                href={contactSettings.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-xs font-bold text-[#171513] dark:text-white flex items-center justify-between group transition-all cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2 truncate">
                  <Share2 className="w-4 h-4 text-pink-500 shrink-0" />
                  <span className="truncate">TikTok AfriSOS</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] shrink-0 ml-1" />
              </a>
            )}

            {contactSettings.whatsappGroupUrl && (
              <a
                href={contactSettings.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-xs font-bold text-[#171513] dark:text-white flex items-center justify-between group transition-all cursor-pointer min-h-[44px] sm:col-span-3"
              >
                <div className="flex items-center gap-2 truncate">
                  <MessageSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="truncate">Rejoindre le Groupe WhatsApp Officiel AfriSOS</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400 group-hover:text-[#D4AF37] shrink-0 ml-1" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* 3. Contenu FAQ ou État collection vide */}
      {totalQuestionsCount === 0 && !loadingFaq ? (
        <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] rounded-3xl border border-[#E5E0D5] dark:border-gray-800 text-gray-400 space-y-3">
          <HelpCircle className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
          <p className="text-sm font-bold text-[#171513] dark:text-white">FAQ bientôt disponible</p>
          <p className="text-xs text-[#6B6661] dark:text-gray-400">
            Les questions fréquentes sont en cours de préparation par l’équipe AfriSOS.
          </p>
          <button
            onClick={onOpenSupportChat}
            className="mt-2 px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Contacter l'Assistance</span>
          </button>
        </div>
      ) : (
        <>
          {/* 3. Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une question (ex: Wallet, SOS, Trajet, GPS, PWA)..."
              className="w-full pl-10 pr-16 py-3 rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:border-[#D4AF37] outline-none shadow-xs transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#6B6661] dark:text-gray-400 hover:text-[#D4AF37] cursor-pointer"
              >
                Effacer
              </button>
            )}
          </div>

          {/* 4. Category Filter Chips (Catégorie sans question active : cachée) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#D4AF37] text-black shadow-xs'
                  : 'bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              Tout voir ({totalQuestionsCount})
            </button>
            {faqCategories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-[#D4AF37] text-black shadow-xs'
                    : 'bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {cat.icon}
                <span>{cat.title}</span>
                <span className="text-[10px] opacity-70">({cat.items.length})</span>
              </button>
            ))}
          </div>

          {/* 5. FAQ Accordion Sections */}
          {faqSub.visible && (
            <div className={`space-y-4 ${!faqSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
              {!faqSub.active && (
                <div className="p-3 mb-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>La FAQ interactive est temporairement suspendue.</span>
                </div>
              )}

              {filteredCategories.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-[#0A0A0A] rounded-3xl border border-[#E5E0D5] dark:border-gray-800 text-gray-400 space-y-2">
                  <HelpCircle className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
                  <p className="text-xs font-bold text-[#171513] dark:text-white">Aucun article ne correspond à votre recherche.</p>
                  <p className="text-[11px] text-[#6B6661] dark:text-gray-400">Essayez d'autres mots-clés ou posez directement votre question à notre équipe.</p>
                  <button
                    onClick={onOpenSupportChat}
                    className="mt-2 px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Contacter l'Assistance</span>
                  </button>
                </div>
              ) : (
                filteredCategories.map(category => (
                  <div key={category.id} className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 shadow-xs space-y-3">
                    <div className="flex items-center gap-2 pb-2 border-b border-[#E5E0D5] dark:border-gray-800/80">
                      {category.icon}
                      <div>
                        <h3 className="text-xs font-black uppercase tracking-wider text-[#171513] dark:text-white">
                          {category.title}
                        </h3>
                        <p className="text-[10px] text-[#6B6661] dark:text-gray-400">
                          {category.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {category.items.map((item, idx) => {
                        const key = `${category.id}-${idx}`;
                        const isOpen = openItemKey === key;
                        return (
                          <div 
                            key={key}
                            className="rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800/80 overflow-hidden transition-all"
                          >
                            <button
                              onClick={() => toggleItem(key)}
                              className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-[#EFECE3] dark:hover:bg-white/5 transition-colors cursor-pointer"
                            >
                              <span className="text-xs font-bold text-[#171513] dark:text-white leading-snug">
                                {item.question}
                              </span>
                              {isOpen ? (
                                <ChevronUp className="w-4 h-4 text-[#D4AF37] shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[#6B6661] dark:text-gray-400 shrink-0" />
                              )}
                            </button>

                            {isOpen && (
                              <div className="px-3.5 pb-3.5 pt-1 text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed border-t border-[#E5E0D5] dark:border-gray-800/60 animate-in fade-in duration-150">
                                {item.answer}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

    
      {/* Footer link to Legal Texts */}
      {onOpenLegalTexts && (
        <div className="pt-4 pb-2 text-center">
          <button
            type="button"
            onClick={onOpenLegalTexts}
            className="text-xs font-bold text-[#D4AF37] hover:underline cursor-pointer inline-flex items-center gap-1.5"
          >
            <span>📜 Consulter la Politique de Confidentialité & les Conditions d'Utilisation</span>
          </button>
        </div>
      )}
    </div>
  );
};
