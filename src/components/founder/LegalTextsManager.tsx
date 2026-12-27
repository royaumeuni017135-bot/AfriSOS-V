import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Send, 
  History, 
  Eye, 
  Edit3, 
  CheckCircle2, 
  AlertCircle,
  Clock,
  User,
  Sparkles,
  ShieldAlert,
  Coins,
  RotateCcw
} from 'lucide-react';
import { 
  getLegalDocument, 
  publishLegalDocument, 
  getLegalDocumentVersions, 
  LegalDocument, 
  LegalDocumentVersion,
  LegalDocId,
  DEFAULT_PRIVACY_CONTENT,
  DEFAULT_TERMS_CONTENT,
  DEFAULT_COINS_CONTENT
} from '../../services/legalDocumentsService';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { LegalTextRenderer } from '../common/LegalTextRenderer';

interface LegalTextsManagerProps {
  onNotify?: (msg: string) => void;
}

export const LegalTextsManager: React.FC<LegalTextsManagerProps> = ({ onNotify }) => {
  const [activeTab, setActiveTab] = useState<LegalDocId>('privacy');
  const [viewMode, setViewMode] = useState<'edit' | 'preview' | 'history'>('edit');

  const [privacyDoc, setPrivacyDoc] = useState<LegalDocument>(DEFAULT_PRIVACY_CONTENT);
  const [termsDoc, setTermsDoc] = useState<LegalDocument>(DEFAULT_TERMS_CONTENT);
  const [coinsDoc, setCoinsDoc] = useState<LegalDocument>(DEFAULT_COINS_CONTENT);

  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [lawyerReviewed, setLawyerReviewed] = useState(false);

  const [versions, setVersions] = useState<LegalDocumentVersion[]>([]);
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    loadDocs();
    const unsubContact = subscribeToContactSettings((settings) => {
      setContactSettings(settings);
    });
    return () => {
      unsubContact();
    };
  }, []);

  const loadDocs = async () => {
    setLoading(true);
    try {
      const p = await getLegalDocument('privacy');
      const t = await getLegalDocument('terms');
      const c = await getLegalDocument('coins');
      setPrivacyDoc(p);
      setTermsDoc(t);
      setCoinsDoc(c);

      if (activeTab === 'privacy') {
        setEditTitle(p.title);
        setEditContent(p.content);
      } else if (activeTab === 'terms') {
        setEditTitle(t.title);
        setEditContent(t.content);
      } else {
        setEditTitle(c.title);
        setEditContent(c.content);
      }

      const vList = await getLegalDocumentVersions(activeTab);
      setVersions(vList);
    } catch (e) {
      console.error(e);
      setErrorMsg("Erreur lors du chargement des documents.");
    } finally {
      setLoading(false);
    }
  };

  const handleTabSwitch = async (tab: LegalDocId) => {
    setActiveTab(tab);
    setViewMode('edit');
    setSuccessMsg('');
    setErrorMsg('');
    setLawyerReviewed(false);

    const target = tab === 'privacy' ? privacyDoc : tab === 'terms' ? termsDoc : coinsDoc;
    setEditTitle(target.title);
    setEditContent(target.content);

    const vList = await getLegalDocumentVersions(tab);
    setVersions(vList);
  };

  const handleLoadTemplate = () => {
    if (activeTab === 'coins') {
      setEditTitle(DEFAULT_COINS_CONTENT.title);
      setEditContent(DEFAULT_COINS_CONTENT.content);
    } else if (activeTab === 'privacy') {
      setEditTitle(DEFAULT_PRIVACY_CONTENT.title);
      setEditContent(DEFAULT_PRIVACY_CONTENT.content);
    } else if (activeTab === 'terms') {
      setEditTitle(DEFAULT_TERMS_CONTENT.title);
      setEditContent(DEFAULT_TERMS_CONTENT.content);
    }
    setSuccessMsg("Modèle chargé dans l'éditeur (non publié).");
    setErrorMsg('');
  };

  // Retour à une ancienne version : on republie son texte comme NOUVELLE version (rien n'est effacé, l'historique reste complet).
  const handleRestoreVersion = async (ver: LegalDocumentVersion) => {
    const tabLabel = activeTab === 'privacy' ? 'Confidentialité' : activeTab === 'terms' ? 'Conditions' : 'Conditions des jetons';
    if (!window.confirm(`Revenir au texte de la version ${ver.version} de (${tabLabel}) ? Il sera publié tout de suite comme nouvelle version. L'historique est conservé.`)) {
      return;
    }
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const newVersionNum = await publishLegalDocument(activeTab, ver.title, ver.content, `Fondateur (retour à la v${ver.version})`);
      const updated: LegalDocument = {
        title: ver.title,
        content: ver.content,
        version: newVersionNum,
        published: true,
        updatedAt: new Date().toISOString(),
        updatedBy: `Fondateur (retour à la v${ver.version})`
      };
      if (activeTab === 'privacy') setPrivacyDoc(updated);
      else if (activeTab === 'terms') setTermsDoc(updated);
      else setCoinsDoc(updated);
      setEditTitle(ver.title);
      setEditContent(ver.content);
      setVersions(await getLegalDocumentVersions(activeTab));
      setSuccessMsg(`Retour effectué : le texte de la v${ver.version} est publié (nouvelle version v${newVersionNum}).`);
      if (onNotify) onNotify(`↩️ Document légal (${activeTab}) : retour à la v${ver.version} (publié en v${newVersionNum})`);
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e.message || "Erreur lors du retour à la version précédente.");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!editTitle.trim() || !editContent.trim()) {
      setErrorMsg("Le titre et le contenu ne peuvent pas être vides.");
      return;
    }

    if (activeTab === 'coins' && !lawyerReviewed) {
      setErrorMsg("Vous devez cocher la case 'J'ai fait relire ce texte par un juriste' avant de pouvoir publier.");
      return;
    }

    const tabLabel = activeTab === 'privacy' ? 'Confidentialité' : activeTab === 'terms' ? 'Conditions' : 'Conditions des jetons';
    if (!window.confirm(`Confirmez-vous la publication de la nouvelle version de (${tabLabel}) ? Cela incrémentera la version et archivera l'ancienne.`)) {
      return;
    }

    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const newVersionNum = await publishLegalDocument(activeTab, editTitle, editContent, 'Fondateur');
      
      const updated: LegalDocument = {
        title: editTitle,
        content: editContent,
        version: newVersionNum,
        published: true,
        updatedAt: new Date().toISOString(),
        updatedBy: 'Fondateur'
      };

      if (activeTab === 'privacy') {
        setPrivacyDoc(updated);
      } else if (activeTab === 'terms') {
        setTermsDoc(updated);
      } else {
        setCoinsDoc(updated);
      }

      const vList = await getLegalDocumentVersions(activeTab);
      setVersions(vList);

      setSuccessMsg(`Version ${newVersionNum} publiée avec succès !`);
      if (onNotify) onNotify(`📜 Document légal (${activeTab}) publié (v${newVersionNum})`);
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e.message || "Erreur lors de la publication.");
    } finally {
      setSaving(false);
    }
  };

  const currentDoc = activeTab === 'privacy' ? privacyDoc : activeTab === 'terms' ? termsDoc : coinsDoc;
  // Version juste avant celle en ligne (la liste est triée de la plus récente à la plus ancienne).
  const previousVersion = versions.find((v) => v.version < currentDoc.version) || null;

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header */}
      <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 rounded-2xl p-4 sm:p-6 shadow-xl backdrop-blur-lg min-w-0 max-w-full">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="min-w-0 max-w-full">
            <div className="flex items-center space-x-3">
              <div className="p-3 bg-[#D4AF37]/10 border border-[#D4AF37]/30 rounded-xl text-[#8A6A12] dark:text-[#D4AF37] shrink-0">
                <FileText className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-bold text-[#171513] dark:text-white tracking-wide truncate">Gestion des Textes Légaux</h1>
                <p className="text-xs sm:text-sm text-[#57524D] dark:text-slate-400 truncate">Politique de Confidentialité, Conditions d'Utilisation et Conditions des Jetons</p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-3 w-full md:w-auto bg-[#FBF9F4] dark:bg-[#050505] p-1.5 rounded-xl border border-[#D4AF37]/30 gap-1 shrink-0">
            <button
              onClick={() => handleTabSwitch('privacy')}
              className={`px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer text-center truncate ${
                activeTab === 'privacy'
                  ? 'bg-[#D4AF37] text-[#171513] shadow-md font-bold'
                  : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
              }`}
            >
              🔒 Confidentialité
            </button>
            <button
              onClick={() => handleTabSwitch('terms')}
              className={`px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer text-center truncate ${
                activeTab === 'terms'
                  ? 'bg-[#D4AF37] text-[#171513] shadow-md font-bold'
                  : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
              }`}
            >
              📜 Conditions
            </button>
            <button
              onClick={() => handleTabSwitch('coins')}
              className={`px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer text-center truncate ${
                activeTab === 'coins'
                  ? 'bg-[#D4AF37] text-[#171513] shadow-md font-bold'
                  : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
              }`}
            >
              🪙 Jetons (réservé)
            </button>
          </div>
        </div>

        {/* View mode switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-t border-[#D4AF37]/30 mt-6 pt-4 gap-4 min-w-0 max-w-full">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center space-x-2">
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 font-semibold w-fit">
                Version : v{currentDoc.version}
              </span>
              <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold border ${
                currentDoc.published 
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' 
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
              }`}>
                {currentDoc.published ? 'Publié' : 'Brouillon / Non publié'}
              </span>
            </div>
            <span className="text-[11px] text-[#57524D] dark:text-slate-400 font-mono">
              Dernière mise à jour : {new Date(currentDoc.updatedAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
            {previousVersion && (
              <button
                type="button"
                onClick={() => handleRestoreVersion(previousVersion)}
                disabled={saving}
                className="mt-2 inline-flex items-center space-x-1.5 w-fit px-3 py-2 rounded-lg text-xs font-bold cursor-pointer bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40 hover:bg-amber-500/25 disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Revenir à la version précédente (v{previousVersion.version})</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 w-full sm:w-auto bg-[#FBF9F4] dark:bg-[#050505] p-1 rounded-xl border border-[#D4AF37]/30 gap-1 shrink-0">
            <button
              onClick={() => setViewMode('edit')}
              className={`flex items-center justify-center space-x-1 px-2 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer min-w-0 ${
                viewMode === 'edit' ? 'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] font-bold border border-[#D4AF37]/40' : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Éditer</span>
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`flex items-center justify-center space-x-1 px-2 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer min-w-0 ${
                viewMode === 'preview' ? 'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] font-bold border border-[#D4AF37]/40' : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Aperçu</span>
            </button>
            <button
              onClick={async () => {
                setViewMode('history');
                const vList = await getLegalDocumentVersions(activeTab);
                setVersions(vList);
              }}
              className={`flex items-center justify-center space-x-1 px-2 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer min-w-0 ${
                viewMode === 'history' ? 'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] font-bold border border-[#D4AF37]/40' : 'text-[#57524D] dark:text-slate-400 hover:text-[#171513] dark:hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Historique ({versions.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Texte des jetons publié : bandeau vert (plus de message « non visible ») */}
      {activeTab === 'coins' && currentDoc?.published && (
        <div className="p-4 rounded-2xl border-2 border-emerald-600/50 bg-emerald-500/10 flex items-start space-x-3 text-[#171513] dark:text-emerald-100" data-testid="coins-published-banner">
          <ShieldAlert className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm font-bold leading-relaxed">
            Publié : les citoyens voient ce texte dans « Textes légaux », onglet Jetons{currentDoc?.version ? ` (version ${currentDoc.version})` : ''}.
          </p>
        </div>
      )}

      {/* Bandeau d'avertissement tant que le texte des jetons n'est pas publié */}
      {activeTab === 'coins' && !currentDoc?.published && (
        <div className="p-4 sm:p-5 bg-amber-500/15 dark:bg-amber-500/10 border-2 border-amber-500/40 rounded-2xl flex items-start space-x-3 text-[#171513] dark:text-amber-200 shadow-md">
          <ShieldAlert className="w-6 h-6 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-1">
            <p className="font-bold text-xs sm:text-sm tracking-wide uppercase text-amber-900 dark:text-amber-300">
              BROUILLON : non visible par les citoyens tant qu'il n'est pas publié
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300/80 leading-relaxed">
              Ce document réglemente l'utilisation des jetons virtuels AfriSOS. Il est créé masqué par défaut (<code className="font-mono text-amber-900 dark:text-amber-200">published: false</code>) et reste inaccessible aux citoyens tant qu'il n'est pas relu par un juriste puis publié par le Fondateur.
            </p>
          </div>
        </div>
      )}

      {/* Feedback Messages */}
      {successMsg && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-600 dark:text-emerald-400 flex items-center space-x-3">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-600 dark:text-red-400 flex items-center space-x-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{errorMsg}</span>
        </div>
      )}

      {/* Main Content Body */}
      {viewMode === 'edit' && (
        <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 rounded-2xl p-4 sm:p-6 shadow-xl space-y-6 min-w-0 max-w-full">
          <div>
            <label className="block text-xs font-semibold text-[#57524D] dark:text-slate-300 uppercase tracking-wider mb-2">
              Titre du Document
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full bg-[#FBF9F4] dark:bg-[#050505] border border-[#D4AF37]/30 rounded-xl px-4 py-3 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] text-sm font-medium"
              placeholder="Titre officiel..."
            />
          </div>

          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-2 gap-2">
              <label className="block text-xs font-semibold text-[#57524D] dark:text-slate-300 uppercase tracking-wider">
                Contenu (Texte brut avec titres # ou -)
              </label>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleLoadTemplate}
                  className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 text-xs font-bold transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Charger le modèle</span>
                </button>
              </div>
            </div>
            <textarea
              rows={16}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full bg-[#FBF9F4] dark:bg-[#050505] border border-[#D4AF37]/30 rounded-xl p-4 text-[#171513] dark:text-white font-mono text-xs sm:text-sm focus:outline-none focus:border-[#D4AF37] leading-relaxed"
              placeholder="Rédigez le texte légal ici..."
            />
          </div>

          {/* Mandatory Lawyer Review Checkbox for Coins */}
          {activeTab === 'coins' && (
            <div className="p-4 bg-[#FBF9F4] dark:bg-[#050505] border border-[#D4AF37]/30 rounded-xl space-y-2">
              <label className="flex items-center space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lawyerReviewed}
                  onChange={(e) => setLawyerReviewed(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300 text-[#D4AF37] focus:ring-[#D4AF37] cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-bold text-[#171513] dark:text-white">
                  J'ai fait relire ce texte par un juriste
                </span>
              </label>
              {!lawyerReviewed && (
                <p className="text-xs text-amber-800 dark:text-amber-400 font-medium pl-7">
                  La relecture juridique est requise pour débloquer le bouton de publication des conditions des jetons.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#D4AF37]/30">
            <button
              onClick={() => {
                setEditTitle(currentDoc.title);
                setEditContent(currentDoc.content);
              }}
              className="px-4 py-2.5 rounded-xl border border-[#D4AF37]/30 text-[#57524D] dark:text-slate-300 hover:bg-[#FBF9F4] dark:hover:bg-[#121620] text-sm font-medium transition-all cursor-pointer"
            >
              Réinitialiser
            </button>
            <button
              disabled={saving || (activeTab === 'coins' && !lawyerReviewed)}
              onClick={handlePublish}
              className={`flex items-center space-x-2 px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg transition-all cursor-pointer ${
                (activeTab === 'coins' && !lawyerReviewed) || saving
                  ? 'bg-gray-300 dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-gray-400/30 cursor-not-allowed opacity-60 shadow-none'
                  : 'bg-[#D4AF37] hover:bg-[#c29f30] text-[#171513]'
              }`}
            >
              <Send className="w-4 h-4" />
              <span>{saving ? 'Publication...' : 'Publier la nouvelle version'}</span>
            </button>
          </div>
        </div>
      )}

      {viewMode === 'preview' && (
        <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 rounded-2xl p-4 sm:p-8 shadow-xl space-y-6 min-w-0 max-w-full">
          <div className="flex items-center justify-between pb-4 border-b border-[#D4AF37]/30">
            <div className="flex items-center space-x-2 text-xs text-[#8A6A12] dark:text-amber-400 bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30 font-medium">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Aperçu (variables dynamiques remplacées)</span>
            </div>
            <span className="text-xs text-[#57524D] dark:text-slate-400 font-mono">v{currentDoc.version}</span>
          </div>

          <div className="bg-[#FBF9F4] dark:bg-[#050505] border border-[#D4AF37]/30 rounded-xl p-4 sm:p-8">
            <h1 className="text-xl sm:text-2xl font-bold text-[#171513] dark:text-white mb-6">
              {editTitle || currentDoc.title}
            </h1>
            <LegalTextRenderer
              content={editContent || currentDoc.content}
              contactSettings={contactSettings}
            />
          </div>
        </div>
      )}

      {viewMode === 'history' && (
        <div className="bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 rounded-2xl p-4 sm:p-6 shadow-xl space-y-6 min-w-0 max-w-full">
          <h2 className="text-lg font-bold text-[#171513] dark:text-white flex items-center space-x-2">
            <History className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
            <span>Historique des versions ({versions.length})</span>
          </h2>

          {versions.length === 0 ? (
            <div className="text-center py-12 text-[#57524D] dark:text-slate-400 text-sm">
              Aucune version archivée pour le moment.
            </div>
          ) : (
            <div className="space-y-4">
              {versions.map((ver) => (
                <div key={ver.versionId} className="bg-[#FBF9F4] dark:bg-[#050505] border border-[#D4AF37]/30 rounded-xl p-4 space-y-3 min-w-0 max-w-full">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center space-x-3 min-w-0">
                      <span className="px-3 py-1 rounded-lg bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 text-xs font-bold shrink-0">
                        Version {ver.version}
                      </span>
                      <span className="text-sm font-semibold text-[#171513] dark:text-white truncate">{ver.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#57524D] dark:text-slate-400 font-mono">
                      <span className="flex items-center space-x-1">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{new Date(ver.updatedAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                      </span>
                      <span className="flex items-center space-x-1">
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span>{ver.updatedBy}</span>
                      </span>
                    </div>
                  </div>
                  <div className="bg-white/60 dark:bg-black/40 p-4 rounded-lg border border-[#D4AF37]/20 text-xs text-[#171513] dark:text-slate-300 max-h-40 overflow-y-auto">
                    <LegalTextRenderer content={ver.content} contactSettings={contactSettings} />
                  </div>
                  {ver.version !== currentDoc.version && (
                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(ver)}
                      disabled={saving}
                      className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40 hover:bg-amber-500/25 disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>Revenir à cette version (v{ver.version})</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

