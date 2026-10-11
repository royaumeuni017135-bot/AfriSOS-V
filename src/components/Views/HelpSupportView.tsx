import React, { useState } from 'react';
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
import { SentinelleUser } from '../../types';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { PageHeader } from '../Navigation/PageHeader';
import { subscribeToContactSettings, AppContactSettings, getWhatsAppLink } from '../../services/contactConfigService';
import { subscribeToFaqSettings, FAQCategoryData, INITIAL_FAQ_DATA } from '../../services/faqConfigService';

interface HelpSupportViewProps {
  onBack: () => void;
  user: SentinelleUser;
  onOpenSupportChat: () => void;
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

export const HelpSupportView: React.FC<HelpSupportViewProps> = ({
  onBack,
  user,
  onOpenSupportChat
}) => {
  const faqSub = useSubFeature('support_faq');
  const ticketSub = useSubFeature('support_ticket');
  const chatLinkSub = useSubFeature('support_chat_link');

  const [searchQuery, setSearchQuery] = useState('');
  const [openItemKey, setOpenItemKey] = useState<string | null>('signalement_sos-0');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);

  React.useEffect(() => {
    const unsub = subscribeToContactSettings((data) => {
      setContactSettings(data);
    });
    return () => unsub();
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

  const [rawFaqCategories, setRawFaqCategories] = useState<FAQCategoryData[]>(INITIAL_FAQ_DATA);

  React.useEffect(() => {
    const unsubFaq = subscribeToFaqSettings((cats) => {
      setRawFaqCategories(cats);
    });
    return () => unsubFaq();
  }, []);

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

  const faqCategories: FAQCategory[] = rawFaqCategories.map(cat => ({
    id: cat.id,
    title: cat.title,
    icon: getCategoryIcon(cat.id),
    description: cat.description,
    items: cat.items.map(item => ({
      question: item.question,
      answer: (cat.id === 'assistance' && item.question.includes('horaires') && contactSettings?.supportHours)
        ? `Les plages d’assistance sont les suivantes : ${contactSettings.supportHours}. Le délai de réponse varie selon le mode affiché (en ligne ou réponse sous 24 h).`
        : item.answer,
      keywords: item.keywords
    }))
  }));

  const totalQuestionsCount = faqCategories.reduce((sum, cat) => sum + cat.items.length, 0);

  const filteredCategories = faqCategories.map(cat => {
    if (selectedCategory !== 'all' && cat.id !== selectedCategory) {
      return { ...cat, items: [] };
    }
    if (!searchQuery.trim()) return cat;

    const query = searchQuery.toLowerCase().trim();
    const matchingItems = cat.items.filter(item => {
      const matchQ = item.question.toLowerCase().includes(query);
      const matchA = item.answer.toLowerCase().includes(query);
      const matchKw = item.keywords?.some(kw => 
        kw.toLowerCase().includes(query) || query.includes(kw.toLowerCase())
      );
      return matchQ || matchA || matchKw;
    });

    return {
      ...cat,
      items: matchingItems
    };
  }).filter(cat => cat.items.length > 0);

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
          <button
            onClick={onOpenSupportChat}
            className="px-3 py-1.5 rounded-xl bg-[var(--gold)] text-black font-extrabold text-xs flex items-center gap-1.5 hover:brightness-110 transition-all shadow-xs shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Support</span>
          </button>
        }
      />

      {/* 2. Primary CTA Banner for Human Support Chat */}
      {chatLinkSub.visible && (
        (() => {
          const isComingSoon = chatLinkSub.status === 'COMING_SOON' || !chatLinkSub.active;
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
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-[#D4AF37] text-black font-bold shadow-xs shrink-0">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif">
                        Conseiller AfriSOS en Direct
                      </h3>
                      {(() => {
                        const badge = getAvailabilityBadge();
                        return (
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border flex items-center gap-1 ${badge.classes}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                            {badge.label}
                          </span>
                        );
                      })()}
                    </div>
                    <p className="text-[11px] text-[#57524D] dark:text-gray-300 mt-0.5 leading-snug">
                      {isComingSoon ? (
                        <>Le chat d'assistance arrive bientôt. {contactSettings?.supportHours ? `Horaires : ${contactSettings.supportHours}.` : ''}</>
                      ) : hasAnyContact ? (
                        <>
                          Vous ne trouvez pas la réponse à votre situation ? Échangez directement avec un conseiller officiel
                          {contactSettings?.email && <> (<strong>{contactSettings.email}</strong>{contactSettings?.phone ? ` • ${contactSettings.phone}` : ''})</>}
                          {!contactSettings?.email && contactSettings?.phone && <> ({contactSettings.phone})</>}.
                        </>
                      ) : (
                        <>Contact bientôt disponible. Échangez avec un conseiller officiel dès l'ouverture des canaux.</>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {!isComingSoon && (
                <button
                  onClick={onOpenSupportChat}
                  className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center justify-center gap-2 transition-all shadow-xs active:scale-[0.99] cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Démarrer une conversation avec un conseiller</span>
                </button>
              )}

              {hasWhatsApp ? (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition-all shadow-xs active:scale-[0.99] cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Nous écrire sur WhatsApp</span>
                </a>
              ) : (
                <div className="text-center text-[11px] text-gray-400 py-1 font-medium">
                  Contact bientôt disponible
                </div>
              )}
            </div>
          );
        })()
      )}

      {/* Guaranteed Support Contact Info (Minimal Access / Real-Time from appSettings/contact) */}
      <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-[11px] text-gray-400 flex items-center justify-between">
        {hasAnyContact ? (
          <>
            <span>Support direct : <strong className="text-[#D4AF37]">{contactSettings?.email || 'Conseiller disponible'}</strong></span>
            {contactSettings?.phone && <span className="font-mono">{contactSettings.phone}</span>}
          </>
        ) : (
          <span className="text-gray-400 font-medium">Contact bientôt disponible</span>
        )}
      </div>

      {/* Official Networks & Community Links (Facebook, TikTok, WhatsApp Group) */}
      {contactSettings && (contactSettings.facebookUrl || contactSettings.tiktokUrl || contactSettings.whatsappGroupUrl) && (
        <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 shadow-xs space-y-2.5">
          <p className="text-xs font-black uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
            <Globe className="w-4 h-4" />
            <span>Réseaux Officiels & Communauté AfriSOS</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {contactSettings.facebookUrl && (
              <a
                href={contactSettings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37] text-xs font-bold text-[#171513] dark:text-white flex items-center justify-between group transition-all cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2 truncate">
                  <Share2 className="w-4 h-4 text-blue-500 shrink-0" />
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

      {/* 4. Category Filter Chips */}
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

    </div>
  );
};
