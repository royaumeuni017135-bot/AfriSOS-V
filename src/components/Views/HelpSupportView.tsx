import React, { useState } from 'react';
import { 
  ArrowLeft, 
  HelpCircle, 
  Search, 
  MessageSquare, 
  User, 
  Wallet, 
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
  PhoneCall,
  Lock
} from 'lucide-react';
import { SentinelleUser } from '../../types';

interface HelpSupportViewProps {
  onBack: () => void;
  user: SentinelleUser;
  onOpenSupportChat: () => void;
}

interface FAQCategory {
  id: string;
  title: string;
  icon: React.ReactNode;
  description: string;
  items: {
    question: string;
    answer: string;
  }[];
}

export const HelpSupportView: React.FC<HelpSupportViewProps> = ({
  onBack,
  user,
  onOpenSupportChat
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [openItemKey, setOpenItemKey] = useState<string | null>('compte-0');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const faqCategories: FAQCategory[] = [
    {
      id: 'compte',
      title: 'Compte & Sécurité',
      icon: <User className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Connexion Google, identité, score de confiance & profil',
      items: [
        {
          question: 'Comment connecter mon compte Google ?',
          answer: 'Accédez aux Paramètres ou cliquez sur "Se connecter avec Google". Votre compte sera instantanément synchronisé avec vos badges et vos points Sentinelle.'
        },
        {
          question: 'Qu’est-ce que le Score de Confiance AfriSOS ?',
          answer: 'Votre score de confiance varie entre 0 et 100. Il augmente au fur et à mesure que vous signalez des incidents réels vérifiés par la communauté et diminue en cas d’alertes abusives.'
        },
        {
          question: 'Comment modifier mes informations personnelles ?',
          answer: 'Allez dans le menu latéral > Paramètres > MON COMPTE > cliquez sur "Éditer". Vous pouvez mettre à jour votre nom public et votre présentation.'
        }
      ]
    },
    {
      id: 'wallet',
      title: 'Wallet & Mobile Money',
      icon: <Wallet className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Solde, recharges, Wave, Orange, MTN & transactions',
      items: [
        {
          question: 'Comment recharger mon Wallet AfriSOS ?',
          answer: 'Dans le menu latéral ou l\'accueil, cliquez sur "Wallet", choisissez le montant à créditer et sélectionnez votre moyen de paiement Mobile Money (Wave, Orange, MTN, Moov) ou Carte bancaire.'
        },
        {
          question: 'Les transactions sont-elles sécurisées ?',
          answer: 'Oui, toutes les transactions sont traitées par des partenaires de paiement certifiés SSL avec vérification directe par OTP Mobile Money.'
        },
        {
          question: 'Où consulter mon historique de recharges ?',
          answer: 'Dans la page Wallet, vous disposez d\'un historique complet détaillant chaque transaction horodatée.'
        }
      ]
    },
    {
      id: 'abonnement',
      title: 'Abonnements & Pass Sécurité',
      icon: <CreditCard className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Pass SOS, formules Sentinelle & offres Pro',
      items: [
        {
          question: 'Quelle est la différence entre les comptes Invité, membre et Pro ?',
          answer: 'Le compte Invité permet d\'accéder aux alertes publiques. Le membre certifié peut déclencher les alertes SOS et cumuler des points. Le compte Pro Business offre une visibilité prioritaire pour les établissements.'
        },
        {
          question: 'Comment résilier ou modifier mon abonnement ?',
          answer: 'Vous pouvez gérer vos abonnements directement depuis la section Paramètres ou en contactant notre assistance en direct.'
        }
      ]
    },
    {
      id: 'afrisos',
      title: 'Fonctionnement AfriSOS & Alertes SOS',
      icon: <AlertTriangle className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Déclenchement d\'urgence, radar de crise & géolocalisation',
      items: [
        {
          question: 'Comment déclencher une alerte SOS d’urgence ?',
          answer: 'Appuyez sur le bouton central "SIGNALER" ou "SOS" de la barre de navigation. Sélectionnez la catégorie de l’incident et validez. L’alerte est transmise instantanément au réseau.'
        },
        {
          question: 'Que se passe-t-il après un signalement ?',
          answer: 'Les Sentinelles et habitants de la zone reçoivent une notification prioritaire. Les témoins peuvent confirmer ou invalider le signalement pour ajuster le niveau d’urgence.'
        },
        {
          question: 'Ma position GPS est-elle partagée en permanence ?',
          answer: 'Non. Votre position GPS n’est utilisée que lors du déclenchement d’une alerte ou de la consultation de la carte de vigilance locale.'
        }
      ]
    },
    {
      id: 'sentinelle',
      title: 'Réseau Sentinelle & Badges',
      icon: <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Niveaux de vigilance, points & statut Sentinelle Officielle',
      items: [
        {
          question: 'Comment devenir Sentinelle Officielle du Quartier ?',
          answer: 'Accumulez des points de vigilance en effectuant des signalements utiles et certifiés dans votre quartier. Dès 500 points et un score de confiance > 80, le statut vous est proposé.'
        },
        {
          question: 'À quoi servent les points gagnés ?',
          answer: 'Ils augmentent votre statut de réseau, débloquent des badges d\'honneur et vous permettent d\'accéder aux fonctionnalités prioritaires de l\'application.'
        }
      ]
    },
    {
      id: 'assistance',
      title: 'Assistance Directe & Support',
      icon: <MessageSquare className="w-4 h-4 text-[#D4AF37]" />,
      description: 'Messagerie 1-à-1 avec l\'équipe officielle AfriSOS',
      items: [
        {
          question: 'Comment contacter directement l’équipe d’assistance ?',
          answer: 'Cliquez sur le bouton "Démarrer une conversation" au sommet de cette page ou dans le menu d’aide. Vous serez mis en relation directe avec notre support.'
        },
        {
          question: 'Quel est le délai moyen de réponse ?',
          answer: 'Notre équipe de modération et d’assistance répond généralement en moins de 15 minutes, 24h/24 et 7j/7.'
        }
      ]
    }
  ];

  const filteredCategories = faqCategories.map(cat => {
    if (selectedCategory !== 'all' && cat.id !== selectedCategory) {
      return { ...cat, items: [] };
    }
    if (!searchQuery.trim()) return cat;

    const query = searchQuery.toLowerCase();
    const matchingItems = cat.items.filter(
      item => item.question.toLowerCase().includes(query) || item.answer.toLowerCase().includes(query)
    );

    return {
      ...cat,
      items: matchingItems
    };
  }).filter(cat => cat.items.length > 0);

  const toggleItem = (key: string) => {
    setOpenItemKey(openItemKey === key ? null : key);
  };

  return (
    <div className="w-full max-w-2xl mx-auto pb-24 space-y-5 animate-in fade-in duration-200">
      
      {/* 1. Top Bar */}
      <div className="flex items-center justify-between pb-3.5 border-b border-gray-800/80 light:border-[#E5E0D5]">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-all active:scale-95"
            title="Retour"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-black font-serif tracking-wider text-white light:text-[#171513] flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#D4AF37]" />
              <span>Aide & Assistance</span>
            </h1>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              Centre d'information & support utilisateur AfriSOS
            </p>
          </div>
        </div>

        <button
          onClick={onOpenSupportChat}
          className="px-3 py-1.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center gap-1.5 hover:bg-[#F3C649] transition-all shadow-sm shrink-0"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Contacter</span>
        </button>
      </div>

      {/* 2. Primary CTA Banner for Support Chat */}
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#1C160B] via-[#0F0D09] to-[#0A0A0A] light:from-[#FAF7F0] light:to-[#FFFFFF] border border-[#D4AF37]/50 shadow-md space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-[#D4AF37] text-black font-bold shadow-md shrink-0">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-white light:text-[#171513] font-serif">
                  Assistance AfriSOS en Direct
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[9px] font-mono font-bold border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Disponible 24h/24
                </span>
              </div>
              <p className="text-[11px] text-gray-300 light:text-[#6B6661] mt-0.5 leading-snug">
                Une question, un problème ou besoin d'aide ? Échangez directement avec notre équipe d'assistance.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={onOpenSupportChat}
          className="w-full py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-extrabold text-xs flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.99]"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Démarrer une conversation avec l'Assistance</span>
        </button>
      </div>

      {/* 3. Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input 
          type="text" 
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher une question (ex: Wallet, SOS, Connexion)..."
          className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 focus:border-[#D4AF37] outline-none shadow-sm transition-all"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-gray-400 hover:text-white"
          >
            Effacer
          </button>
        )}
      </div>

      {/* 4. Category Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all ${
            selectedCategory === 'all'
              ? 'bg-[#D4AF37] text-black'
              : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-400 hover:text-white light:text-[#6B6661]'
          }`}
        >
          Tout voir
        </button>
        {faqCategories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              selectedCategory === cat.id
                ? 'bg-[#D4AF37] text-black'
                : 'bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-400 hover:text-white light:text-[#6B6661]'
            }`}
          >
            {cat.icon}
            <span>{cat.title}</span>
          </button>
        ))}
      </div>

      {/* 5. FAQ Accordion Sections */}
      <div className="space-y-4">
        {filteredCategories.length === 0 ? (
          <div className="p-8 text-center bg-[#0A0A0A] light:bg-[#FFFFFF] rounded-3xl border border-gray-800 light:border-[#E5E0D5] text-gray-400 space-y-2">
            <HelpCircle className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
            <p className="text-xs font-bold text-white light:text-[#171513]">Aucun article d'aide ne correspond à votre recherche.</p>
            <p className="text-[11px] text-gray-400">Essayez d'autres mots-clés ou posez directement votre question à notre assistance.</p>
            <button
              onClick={onOpenSupportChat}
              className="mt-2 px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs inline-flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Contacter l'Assistance</span>
            </button>
          </div>
        ) : (
          filteredCategories.map(category => (
            <div key={category.id} className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-gray-800/60 light:border-[#E5E0D5]">
                {category.icon}
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-white light:text-[#171513]">
                    {category.title}
                  </h3>
                  <p className="text-[10px] text-gray-400 light:text-[#6B6661]">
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
                      className="rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] overflow-hidden transition-all"
                    >
                      <button
                        onClick={() => toggleItem(key)}
                        className="w-full p-3.5 text-left flex items-center justify-between gap-3 hover:bg-white/5 light:hover:bg-[#EFECE3] transition-colors"
                      >
                        <span className="text-xs font-bold text-white light:text-[#171513]">
                          {item.question}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-3.5 pb-3.5 pt-1 text-[11px] text-gray-300 light:text-[#6B6661] leading-relaxed border-t border-gray-800/60 light:border-[#E5E0D5] animate-in fade-in duration-150">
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

    </div>
  );
};
