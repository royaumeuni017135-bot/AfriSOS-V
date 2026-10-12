import React, { useState, useEffect } from 'react';
import { 
  HelpCircle, 
  Plus, 
  Trash2, 
  Edit3, 
  Save, 
  CheckCircle2, 
  ChevronDown, 
  ChevronUp, 
  Search,
  Sparkles,
  BookOpen
} from 'lucide-react';
import { 
  FAQCategoryData, 
  FAQItemData, 
  subscribeToFaqSettings, 
  saveFaqSettings, 
  INITIAL_FAQ_DATA 
} from '../../services/faqConfigService';

interface FaqAdminManagerProps {
  onNotify?: (msg: string) => void;
}

export const FaqAdminManager: React.FC<FaqAdminManagerProps> = ({ onNotify }) => {
  const [categories, setCategories] = useState<FAQCategoryData[]>(INITIAL_FAQ_DATA);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState<string>('signalement_sos');
  
  // Édition d'un article existant ou création
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemQuestion, setItemQuestion] = useState('');
  const [itemAnswer, setItemAnswer] = useState('');
  const [itemKeywords, setItemKeywords] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    const unsub = subscribeToFaqSettings((cats) => {
      setCategories(cats);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const currentCategory = categories.find(c => c.id === selectedCatId) || categories[0];

  const handleStartAdd = () => {
    setEditingItemId(null);
    setItemQuestion('');
    setItemAnswer('');
    setItemKeywords('');
    setShowAddForm(true);
  };

  const handleStartEdit = (item: FAQItemData) => {
    setEditingItemId(item.id);
    setItemQuestion(item.question);
    setItemAnswer(item.answer);
    setItemKeywords(item.keywords ? item.keywords.join(', ') : '');
    setShowAddForm(true);
  };

  const handleCancelForm = () => {
    setShowAddForm(false);
    setEditingItemId(null);
    setItemQuestion('');
    setItemAnswer('');
    setItemKeywords('');
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemQuestion.trim() || !itemAnswer.trim()) {
      alert('Veuillez renseigner la question et la réponse.');
      return;
    }

    setSaving(true);
    try {
      const parsedKeywords = itemKeywords
        .split(',')
        .map(k => k.trim())
        .filter(k => k.length > 0);

      const updatedCategories = categories.map(cat => {
        if (cat.id !== selectedCatId) return cat;

        let updatedItems: FAQItemData[];
        if (editingItemId) {
          // Mise à jour existante
          updatedItems = cat.items.map(item => {
            if (item.id === editingItemId) {
              return {
                ...item,
                question: itemQuestion.trim(),
                answer: itemAnswer.trim(),
                keywords: parsedKeywords
              };
            }
            return item;
          });
        } else {
          // Nouvel ajout
          const newItem: FAQItemData = {
            id: `faq_${Date.now()}`,
            question: itemQuestion.trim(),
            answer: itemAnswer.trim(),
            keywords: parsedKeywords
          };
          updatedItems = [newItem, ...cat.items];
        }

        return {
          ...cat,
          items: updatedItems
        };
      });

      await saveFaqSettings(updatedCategories);
      setCategories(updatedCategories);
      setShowAddForm(false);
      setEditingItemId(null);
      setItemQuestion('');
      setItemAnswer('');
      setItemKeywords('');
      setSaveSuccess(true);
      if (onNotify) {
        onNotify('Base FAQ synchronisée en temps réel pour tous les citoyens.');
      }
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      alert('Erreur enregistrement FAQ : ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!confirm('Supprimer définitivement cet article de la FAQ ?')) return;

    setSaving(true);
    try {
      const updatedCategories = categories.map(cat => {
        if (cat.id !== selectedCatId) return cat;
        return {
          ...cat,
          items: cat.items.filter(item => item.id !== itemId)
        };
      });

      await saveFaqSettings(updatedCategories);
      setCategories(updatedCategories);
      if (onNotify) {
        onNotify('Article FAQ supprimé avec succès.');
      }
    } catch (err: any) {
      alert('Erreur suppression : ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const totalQuestions = categories.reduce((sum, c) => sum + c.items.length, 0);

  const filteredItems = (currentCategory?.items || []).filter(item => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Header FAQ Management */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-widest font-black text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
              BASE DE CONNAISSANCES CITOYENNE
            </span>
            <span className="text-[10px] font-mono text-emerald-500 font-bold">
              • {totalQuestions} questions synchronisées
            </span>
          </div>
          <h3 className="text-base font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-1">
            Gestion Intégrale de la FAQ & Réponses Citoyennes
          </h3>
          <p className="text-xs text-[#6B6661] dark:text-gray-400 mt-0.5">
            Toute modification ou ajout est instantanément répercuté sur l'écran d'Aide des citoyens et disponible pour la recherche.
          </p>
        </div>

        <button
          type="button"
          onClick={handleStartAdd}
          className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une question</span>
        </button>
      </div>

      {saveSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>FAQ enregistrée avec succès dans Firestore (`appSettings/faq`) et synchronisée en temps réel !</span>
        </div>
      )}

      {/* Categories chips selector */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {categories.map(cat => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setSelectedCatId(cat.id);
              setShowAddForm(false);
            }}
            className={`px-3 py-2 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
              selectedCatId === cat.id
                ? 'bg-[#D4AF37] text-black shadow-md'
                : 'bg-white dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <span>{cat.title}</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {cat.items.length}
            </span>
          </button>
        ))}
      </div>

      {/* Formulaire d'ajout ou d'édition */}
      {showAddForm && (
        <form onSubmit={handleSaveItem} className="p-5 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border-2 border-[#D4AF37]/50 shadow-md space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-2">
              <BookOpen className="w-4 h-4" />
              <span>{editingItemId ? 'Modifier la question' : 'Nouvelle question pour : ' + currentCategory.title}</span>
            </h4>
            <span className="text-[10px] font-mono text-gray-400">Catégorie : {currentCategory.id}</span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                Question posée par le citoyen *
              </label>
              <input
                type="text"
                value={itemQuestion}
                onChange={(e) => setItemQuestion(e.target.value)}
                placeholder="Ex: Comment déclarer un vol ou une agression ?"
                className="w-full p-3 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                Réponse officielle AfriSOS *
              </label>
              <textarea
                value={itemAnswer}
                onChange={(e) => setItemAnswer(e.target.value)}
                placeholder="Rédigez la réponse détaillée et bienveillante..."
                rows={4}
                className="w-full p-3 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                Mots-clés pour la recherche (séparés par des virgules)
              </label>
              <input
                type="text"
                value={itemKeywords}
                onChange={(e) => setItemKeywords(e.target.value)}
                placeholder="vol, agression, urgence, plainte"
                className="w-full p-2.5 rounded-xl bg-white dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCancelForm}
              className="px-4 py-2 rounded-xl text-xs font-bold text-gray-400 hover:text-white"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center gap-1.5 transition-all shadow-md disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Enregistrement...' : (editingItemId ? 'Mettre à jour' : 'Publier dans la FAQ')}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search Filter dans la catégorie */}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchFilter}
          onChange={(e) => setSearchFilter(e.target.value)}
          placeholder={`Filtrer parmi les ${currentCategory?.items?.length || 0} questions de cette catégorie...`}
          className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 text-xs text-[#171513] dark:text-white outline-none focus:border-[#D4AF37]"
        />
      </div>

      {/* Items list */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-[#0A0D14] rounded-2xl border border-dashed border-[#E5E0D5] dark:border-gray-800 text-gray-400">
            <p className="text-xs font-bold">Aucune question trouvée dans cette catégorie.</p>
            <p className="text-[11px] mt-1">Cliquez sur « Ajouter une question » ci-dessus pour en créer une.</p>
          </div>
        ) : (
          filteredItems.map((item, idx) => (
            <div
              key={item.id || idx}
              className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 transition-all space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <h5 className="text-xs font-bold text-[#171513] dark:text-white leading-snug">
                    {item.question}
                  </h5>
                  <p className="text-[11px] text-[#57524D] dark:text-gray-300 mt-1 leading-relaxed">
                    {item.answer}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(item)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-[#D4AF37] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    title="Modifier"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {item.keywords && item.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1 border-t border-[#E5E0D5]/60 dark:border-gray-800/60">
                  {item.keywords.map((kw, kidx) => (
                    <span key={kidx} className="text-[9px] px-2 py-0.5 rounded-md bg-[#FAF7F0] dark:bg-white/5 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/20 font-mono">
                      #{kw}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export { FaqAdminManager as FaqQuestionsManager };
