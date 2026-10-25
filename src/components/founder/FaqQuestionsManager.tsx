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
  BookOpen,
  Power,
  PowerOff,
  Layers,
  AlertTriangle
} from 'lucide-react';
import { 
  FAQCategoryData, 
  FAQItemData, 
  subscribeToFaqSettings, 
  saveFaqSettings, 
  INITIAL_FAQ_DATA,
  isFaqCategoryEnabled
} from '../../services/faqConfigService';

interface FaqAdminManagerProps {
  onNotify?: (msg: string) => void;
}

export const FaqAdminManager: React.FC<FaqAdminManagerProps> = ({ onNotify }) => {
  const [categories, setCategories] = useState<FAQCategoryData[]>(INITIAL_FAQ_DATA);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState<string>('signalement_sos');
  const [showOverviewGrid, setShowOverviewGrid] = useState(true);
  
  // Édition d'un article existant ou création
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemQuestion, setItemQuestion] = useState('');
  const [itemAnswer, setItemAnswer] = useState('');
  const [itemKeywords, setItemKeywords] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [statusNotification, setStatusNotification] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeToFaqSettings((cats) => {
      setCategories(cats);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const currentCategory = categories.find(c => c.id === selectedCatId) || categories[0];
  const isCurrentCatEnabled = isFaqCategoryEnabled(currentCategory);

  const totalQuestions = categories.reduce((sum, cat) => sum + (cat.items?.length || 0), 0);
  const activeCategoriesCount = categories.filter(c => isFaqCategoryEnabled(c)).length;
  const disabledCategoriesCount = categories.length - activeCategoriesCount;

  // Bascule du statut d'un groupement (Activer / Désactiver)
  const handleToggleCategoryStatus = async (catId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targetCat = categories.find(c => c.id === catId);
    if (!targetCat) return;

    const currentEnabled = isFaqCategoryEnabled(targetCat);
    const newEnabled = !currentEnabled;

    const updatedCategories = categories.map(cat => {
      if (cat.id === catId) {
        return {
          ...cat,
          enabled: newEnabled
        };
      }
      return cat;
    });

    setCategories(updatedCategories);
    setSaving(true);
    try {
      await saveFaqSettings(updatedCategories);
      const actionName = newEnabled ? 'activé' : 'désactivé';
      const visibilityText = newEnabled ? 'affiché pour les citoyens' : 'masqué pour les citoyens';
      const msg = `Groupement « ${targetCat.title} » ${actionName} (${visibilityText}).`;
      
      setStatusNotification(msg);
      setSaveSuccess(true);
      if (onNotify) {
        onNotify(msg);
      }
      setTimeout(() => {
        setSaveSuccess(false);
        setStatusNotification(null);
      }, 4000);
    } catch (err: any) {
      console.error('Erreur bascule statut catégorie FAQ:', err);
      alert('Erreur lors de la modification : ' + err.message);
    } finally {
      setSaving(false);
    }
  };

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
          updatedItems = [newItem, ...(cat.items || [])];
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
      setSaveSuccess(true);
      if (onNotify) {
        onNotify('Article FAQ supprimé avec succès.');
      }
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      alert('Erreur suppression FAQ : ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = (currentCategory?.items || []).filter(item => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* 1. Header FAQ Management */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] uppercase tracking-widest font-black text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
              BASE DE CONNAISSANCES CITOYENNE
            </span>
            <span className="text-[10px] font-mono text-emerald-500 font-bold">
              • {totalQuestions} questions synchronisées
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              {activeCategoriesCount} groupements actifs
            </span>
            {disabledCategoriesCount > 0 && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                {disabledCategoriesCount} désactivé{disabledCategoriesCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <h3 className="text-base font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-1">
            Gestion Intégrale de la FAQ & Désactivation des Modules
          </h3>
          <p className="text-xs text-[#6B6661] dark:text-gray-400 mt-0.5">
            Chaque groupement de questions peut être désactivé en un clic. Lorsqu'un module est désactivé, il est immédiatement masqué de l'application citoyenne.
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
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2 font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{statusNotification || 'FAQ enregistrée avec succès dans Firestore (`appSettings/faq`) et synchronisée en temps réel !'}</span>
        </div>
      )}

      {/* 2. Panneau Souverain : Désactivation directe des 7 groupements de questions */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E0D5] dark:border-gray-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-widest font-black text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded-full border border-[#D4AF37]/30 flex items-center gap-1">
                <Layers className="w-3 h-3" />
                DÉSACTIVATION DES MODULES DE QUESTIONS
              </span>
              <span className="text-[11px] font-mono text-emerald-500 font-bold">
                {activeCategoriesCount} Actifs
              </span>
              {disabledCategoriesCount > 0 && (
                <span className="text-[11px] font-mono text-red-500 font-bold">
                  • {disabledCategoriesCount} Masqué{disabledCategoriesCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <h4 className="text-sm font-black font-serif text-[#171513] dark:text-white mt-1">
              Bouton Désactiver sur chaque groupement
            </h4>
            <p className="text-[11px] text-[#6B6661] dark:text-gray-400 mt-0.5">
              Appuyez sur « Désactiver » pour retirer immédiatement un groupement de l'application citoyenne, ou sur « Activer » pour le réafficher.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowOverviewGrid(!showOverviewGrid)}
            className="text-xs font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-center"
          >
            <span>{showOverviewGrid ? 'Masquer la grille' : 'Afficher la grille complète'}</span>
            {showOverviewGrid ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {showOverviewGrid && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {categories.map((cat) => {
              const isEnabled = isFaqCategoryEnabled(cat);
              const isSelected = selectedCatId === cat.id;

              return (
                <div
                  key={cat.id}
                  onClick={() => {
                    setSelectedCatId(cat.id);
                    setShowAddForm(false);
                  }}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-[#D4AF37] bg-[#FAF7F0] dark:bg-black/60 shadow-md ring-1 ring-[#D4AF37]/50'
                      : isEnabled
                        ? 'border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0E111A] hover:border-[#D4AF37]/50'
                        : 'border-red-500/40 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 hover:border-red-500/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#171513] dark:text-white truncate">
                          {cat.title}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#6B6661] dark:text-gray-400 line-clamp-1 mt-0.5">
                        {cat.description}
                      </p>
                    </div>

                    <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold shrink-0 bg-black/5 dark:bg-white/10 text-[#6B6661] dark:text-gray-300">
                      {cat.items?.length || 0} Q
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E0D5]/60 dark:border-gray-800/60">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${isEnabled ? 'bg-emerald-500' : 'bg-red-500'}`} />
                      <span className={`text-[10px] font-mono font-extrabold uppercase ${
                        isEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}>
                        {isEnabled ? 'Actif' : 'Désactivé'}
                      </span>
                    </div>

                    {/* BOUTON DÉSACTIVER / ACTIVER SUR CHAQUE MODULE */}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={(e) => handleToggleCategoryStatus(cat.id, e)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer ${
                        isEnabled
                          ? 'bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
                          : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                      }`}
                      title={isEnabled ? 'Désactiver ce groupement' : 'Réactiver ce groupement'}
                    >
                      {isEnabled ? (
                        <>
                          <PowerOff className="w-3.5 h-3.5" />
                          <span>Désactiver</span>
                        </>
                      ) : (
                        <>
                          <Power className="w-3.5 h-3.5" />
                          <span>Activer</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Sélecteur de catégorie en onglets horizontaux */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {categories.map(cat => {
          const isEnabled = isFaqCategoryEnabled(cat);
          const isSelected = selectedCatId === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCatId(cat.id);
                setShowAddForm(false);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                isSelected
                  ? 'bg-[#D4AF37] text-black shadow-md'
                  : isEnabled
                    ? 'bg-white dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white'
                    : 'bg-red-500/10 dark:bg-red-950/20 border border-red-500/30 text-red-500 dark:text-red-400 opacity-80'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isEnabled ? 'bg-emerald-500' : 'bg-red-500'}`} />
              <span>{cat.title}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
                {cat.items?.length || 0}
              </span>
              {!isEnabled && (
                <span className="text-[9px] px-1 rounded bg-red-500/20 text-red-500 font-sans font-bold">
                  OFF
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 4. Barre d'état du groupement sélectionné avec bouton Activer / Désactiver dédié */}
      {currentCategory && (
        <div className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isCurrentCatEnabled 
            ? 'bg-white dark:bg-[#0A0D14] border-[#D4AF37]/40 shadow-xs' 
            : 'bg-red-500/10 dark:bg-red-950/30 border-red-500/40 shadow-xs'
        }`}>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-[#171513] dark:text-white">
                {currentCategory.title}
              </h4>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase ${
                isCurrentCatEnabled
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  : 'bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/40'
              }`}>
                {isCurrentCatEnabled ? '● Visible pour les citoyens' : '✕ Masqué pour les citoyens'}
              </span>
            </div>
            <p className="text-xs text-[#6B6661] dark:text-gray-400">
              {currentCategory.description} • {currentCategory.items?.length || 0} question{(currentCategory.items?.length || 0) > 1 ? 's' : ''}
            </p>
          </div>

          {/* Bouton de désactivation/activation dédié pour ce groupement */}
          <button
            type="button"
            disabled={saving}
            onClick={() => handleToggleCategoryStatus(currentCategory.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-sm active:scale-95 cursor-pointer shrink-0 ${
              isCurrentCatEnabled
                ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
            }`}
          >
            {isCurrentCatEnabled ? (
              <>
                <PowerOff className="w-4 h-4" />
                <span>Désactiver ce groupement</span>
              </>
            ) : (
              <>
                <Power className="w-4 h-4" />
                <span>Activer ce groupement</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Avertissement visuel lorsque le groupement est désactivé */}
      {!isCurrentCatEnabled && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              <strong>Ce groupement est actuellement DÉSACTIVÉ.</strong> Il ne s'affiche pas pour les citoyens dans l'onglet Aide.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleToggleCategoryStatus(currentCategory.id)}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shrink-0 transition-all cursor-pointer shadow-xs self-start sm:self-center"
          >
            Réactiver maintenant
          </button>
        </div>
      )}

      {/* 5. Formulaire d'ajout ou d'édition de question */}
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
              className="px-4 py-2 rounded-xl text-xs font-bold text-gray-400 hover:text-white cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs flex items-center gap-1.5 transition-all shadow-md disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Enregistrement...' : (editingItemId ? 'Mettre à jour' : 'Publier dans la FAQ')}</span>
            </button>
          </div>
        </form>
      )}

      {/* 6. Search Filter dans la catégorie */}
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

      {/* 7. Items list */}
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
              className={`p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border transition-all space-y-2.5 ${
                isCurrentCatEnabled 
                  ? 'border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
                  : 'border-red-500/20 dark:border-red-900/30 bg-red-50/10 dark:bg-red-950/10'
              }`}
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
                    className="p-1.5 rounded-lg text-gray-400 hover:text-[#D4AF37] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                    title="Modifier"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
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
