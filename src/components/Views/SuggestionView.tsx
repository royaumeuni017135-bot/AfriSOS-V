import React, { useState } from 'react';
import { 
  Lightbulb, 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  Info,
  Loader2
} from 'lucide-react';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { UserFeedbackRepository } from '../../repositories/UserFeedbackRepository';
import { useAuth } from '../../context/AuthContext';

interface SuggestionViewProps {
  onBack: () => void;
}

const SUGGESTION_CATEGORIES = [
  'Nouvelle fonctionnalité',
  'Sécurité citoyenne & Terrain',
  'Ergonomie & Interface',
  'Services & Partenaires Pro',
  'Mobilité & Trajets protégés',
  'Système de points Sentinelle',
  'Autre idée'
];

export const SuggestionView: React.FC<SuggestionViewProps> = ({ onBack }) => {
  const { user } = useAuth();

  const [category, setCategory] = useState<string>(SUGGESTION_CATEGORIES[0]);
  const [priority, setPriority] = useState<'FAIBLE' | 'MOYENNE' | 'HAUTE'>('MOYENNE');
  const [content, setContent] = useState('');
  const [context, setContext] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setErrorMessage('Veuillez décrire votre suggestion.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const created = await UserFeedbackRepository.createSuggestion({
        category,
        content,
        priority,
        context: context.trim() || undefined,
        user
      });

      setSubmittedId(created.id);
    } catch (err: any) {
      console.error('[SuggestionView] Error submitting suggestion:', err);
      setErrorMessage(err?.message || 'Une erreur est survenue lors de l\'envoi de la suggestion.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#FBF9F4] dark:bg-[#050505] text-[#171513] dark:text-[#F5F1E6] font-sans transition-colors duration-300">
      
      {/* Header Android-First */}
      <header className="px-4 py-3 bg-[#FFFFFF] dark:bg-[#0E0E0E] border-b border-[#E5E0D5] dark:border-gray-800 flex items-center gap-3 sticky top-0 z-10 shadow-xs">
        <AndroidBackButton onClick={onBack} label="Retour" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            <h1 className="text-sm font-black font-serif uppercase tracking-tight truncate">
              Faire une suggestion
            </h1>
          </div>
          <p className="text-[10px] text-[#6B6661] dark:text-gray-400 font-medium truncate">
            Partagez vos idées pour améliorer le réseau AfriSOS
          </p>
        </div>
      </header>

      {/* Formulaire */}
      <div className="flex-1 overflow-y-auto p-4 max-w-xl mx-auto w-full space-y-4">
        
        {submittedId ? (
          // État Succès Réel
          <div className="p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-center space-y-4 shadow-sm animate-in fade-in zoom-in-95">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
              <Sparkles className="w-8 h-8 text-[#D4AF37]" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-black font-serif">Merci pour votre recommandation !</h2>
              <p className="text-xs text-[#6B6661] dark:text-gray-400 leading-relaxed">
                Votre idée a été enregistrée dans la feuille de route produit d'AfriSOS. Notre équipe étudie chaque proposition avec attention.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 font-mono text-xs">
              <span className="text-[10px] text-[#6B6661] block">RÉFÉRENCE DE LA RECOMMANDATION</span>
              <strong className="text-[#D4AF37]">{submittedId}</strong>
            </div>
            <button
              onClick={onBack}
              className="w-full py-3 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
            >
              Retour
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            
            {/* Bannière explicative */}
            <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#1A2234] border border-[#D4AF37]/20 flex items-start gap-2.5 text-xs">
              <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
              <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed">
                Les meilleures fonctionnalités d'AfriSOS proviennent des retours du terrain. Proposez une amélioration concrète pour votre communauté.
              </p>
            </div>

            {/* Message d'erreur */}
            {errorMessage && (
              <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center gap-2 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* 1. Catégorie de suggestion */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
                Catégorie de l'idée
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-xs font-bold text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
              >
                {SUGGESTION_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* 2. Priorité perçue */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
                Niveau de priorité souhaité
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'FAIBLE', label: 'Confort' },
                  { id: 'MOYENNE', label: 'Utile' },
                  { id: 'HAUTE', label: 'Prioritaire' }
                ].map(p => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setPriority(p.id as any)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      priority === p.id
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-black shadow-xs'
                        : 'bg-[#FFFFFF] dark:bg-[#111114] text-[#57524D] dark:text-gray-300 border-[#E5E0D5] dark:border-gray-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Description de l'idée */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
                Votre suggestion détaillée <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Exemple : Ajouter un filtre pour voir uniquement les signalements validés par au moins 2 sentinelles..."
                className="w-full p-3.5 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:outline-none focus:border-[#D4AF37] leading-relaxed resize-none"
              />
            </div>

            {/* 4. Contexte ou cas d'usage (optionnel) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
                Contexte ou motivation (Optionnel)
              </label>
              <input
                type="text"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Exemple : Très utile lors des déplacements de nuit à Yopougon"
                className="w-full p-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#111114] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white placeholder-gray-400 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Bouton d'envoi */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !content.trim()}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-all disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Transmission de la suggestion...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Transmettre la suggestion</span>
                  </>
                )}
              </button>
            </div>

          </form>
        )}

      </div>
    </div>
  );
};
