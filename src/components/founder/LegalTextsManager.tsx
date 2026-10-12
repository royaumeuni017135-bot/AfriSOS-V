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
  Sparkles
} from 'lucide-react';
import { 
  getLegalDocument, 
  publishLegalDocument, 
  getLegalDocumentVersions, 
  LegalDocument, 
  LegalDocumentVersion,
  DEFAULT_PRIVACY_CONTENT,
  DEFAULT_TERMS_CONTENT
} from '../../services/legalDocumentsService';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { LegalTextRenderer } from '../common/LegalTextRenderer';

interface LegalTextsManagerProps {
  onNotify?: (msg: string) => void;
}

export const LegalTextsManager: React.FC<LegalTextsManagerProps> = ({ onNotify }) => {
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms'>('privacy');
  const [viewMode, setViewMode] = useState<'edit' | 'preview' | 'history'>('edit');

  const [privacyDoc, setPrivacyDoc] = useState<LegalDocument>(DEFAULT_PRIVACY_CONTENT);
  const [termsDoc, setTermsDoc] = useState<LegalDocument>(DEFAULT_TERMS_CONTENT);

  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');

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
      setPrivacyDoc(p);
      setTermsDoc(t);

      if (activeTab === 'privacy') {
        setEditTitle(p.title);
        setEditContent(p.content);
      } else {
        setEditTitle(t.title);
        setEditContent(t.content);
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

  const handleTabSwitch = async (tab: 'privacy' | 'terms') => {
    setActiveTab(tab);
    setViewMode('edit');
    setSuccessMsg('');
    setErrorMsg('');

    const target = tab === 'privacy' ? privacyDoc : termsDoc;
    setEditTitle(target.title);
    setEditContent(target.content);

    const vList = await getLegalDocumentVersions(tab);
    setVersions(vList);
  };

  const handlePublish = async () => {
    if (!editTitle.trim() || !editContent.trim()) {
      setErrorMsg("Le titre et le contenu ne peuvent pas être vides.");
      return;
    }

    if (!window.confirm(`Confirmez-vous la publication de la nouvelle version de (${activeTab === 'privacy' ? 'Confidentialité' : 'Conditions'}) ? Cela incrémentera la version et archivera l'ancienne.`)) {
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
      } else {
        setTermsDoc(updated);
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

  const currentDoc = activeTab === 'privacy' ? privacyDoc : termsDoc;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900/90 border border-[#D4AF37]/30 rounded-2xl p-6 shadow-xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-3">
              <div className="p-3 bg-[#D4AF37]/10 border border-[#D4AF37]/30 rounded-xl text-[#D4AF37]">
                <FileText className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-wide">Gestion des Textes Légaux</h1>
                <p className="text-sm text-slate-400">Politique de Confidentialité et Conditions d'Utilisation officielles</p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center bg-slate-950 p-1.5 rounded-xl border border-slate-800">
            <button
              onClick={() => handleTabSwitch('privacy')}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'privacy'
                  ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🔒 Confidentialité
            </button>
            <button
              onClick={() => handleTabSwitch('terms')}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'terms'
                  ? 'bg-[#D4AF37] text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              📜 Conditions d'Utilisation
            </button>
          </div>
        </div>

        {/* View mode switcher */}
        <div className="flex items-center justify-between border-t border-slate-800 mt-6 pt-4">
          <div className="flex items-center space-x-2">
            <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 font-medium">
              Version active : v{currentDoc.version}
            </span>
            <span className="text-xs text-slate-400">
              Dernière mise à jour : {new Date(currentDoc.updatedAt).toLocaleString()}
            </span>
          </div>

          <div className="flex items-center space-x-2 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => setViewMode('edit')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'edit' ? 'bg-slate-800 text-[#D4AF37]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Éditer</span>
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'preview' ? 'bg-slate-800 text-[#D4AF37]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Aperçu Citoyen</span>
            </button>
            <button
              onClick={async () => {
                setViewMode('history');
                const vList = await getLegalDocumentVersions(activeTab);
                setVersions(vList);
              }}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'history' ? 'bg-slate-800 text-[#D4AF37]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Historique ({versions.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Messages */}
      {successMsg && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 flex items-center space-x-3">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 flex items-center space-x-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{errorMsg}</span>
        </div>
      )}

      {/* Main Content Body */}
      {viewMode === 'edit' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              Titre du Document
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-[#D4AF37] text-sm font-medium"
              placeholder="Titre officiel..."
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Contenu (Texte brut avec titres # ou -)
              </label>
              <span className="text-xs text-slate-400">
                Variables supportées : <code className="text-[#D4AF37]">{'{{EMAIL}}'}</code>, <code className="text-[#D4AF37]">{'{{WHATSAPP}}'}</code>, <code className="text-[#D4AF37]">{'{{FACEBOOK}}'}</code>
              </span>
            </div>
            <textarea
              rows={16}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-4 text-white font-mono text-xs sm:text-sm focus:outline-none focus:border-[#D4AF37] leading-relaxed"
              placeholder="Rédigez le texte légal ici..."
            />
          </div>

          <div className="flex items-center justify-end space-x-4 pt-4 border-t border-slate-800">
            <button
              onClick={() => {
                setEditTitle(currentDoc.title);
                setEditContent(currentDoc.content);
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-sm font-medium transition-all cursor-pointer"
            >
              Réinitialiser
            </button>
            <button
              disabled={saving}
              onClick={handlePublish}
              className="flex items-center space-x-2 px-6 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#c29f30] text-slate-950 font-bold text-sm shadow-lg transition-all disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{saving ? 'Publication...' : 'Publier la nouvelle version'}</span>
            </button>
          </div>
        </div>
      )}

      {viewMode === 'preview' && (
        <div className="bg-slate-900/90 border border-[#D4AF37]/30 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div className="flex items-center space-x-2 text-xs text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Aperçu Citoyen (variables dynamiques remplacées)</span>
            </div>
            <span className="text-xs text-slate-400">v{currentDoc.version}</span>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-6 sm:p-8">
            <h1 className="text-xl sm:text-2xl font-bold text-white mb-6">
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
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <h2 className="text-lg font-bold text-white flex items-center space-x-2">
            <History className="w-5 h-5 text-[#D4AF37]" />
            <span>Historique des versions publiées ({versions.length})</span>
          </h2>

          {versions.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              Aucune version archivée pour le moment.
            </div>
          ) : (
            <div className="space-y-4">
              {versions.map((ver) => (
                <div key={ver.versionId} className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <span className="px-3 py-1 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 text-xs font-bold">
                        Version {ver.version}
                      </span>
                      <span className="text-sm font-semibold text-white">{ver.title}</span>
                    </div>
                    <div className="flex items-center space-x-4 text-xs text-slate-400">
                      <span className="flex items-center space-x-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{new Date(ver.updatedAt).toLocaleString()}</span>
                      </span>
                      <span className="flex items-center space-x-1">
                        <User className="w-3.5 h-3.5" />
                        <span>{ver.updatedBy}</span>
                      </span>
                    </div>
                  </div>
                  <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-800 text-xs text-slate-300 max-h-40 overflow-y-auto">
                    <LegalTextRenderer content={ver.content} contactSettings={contactSettings} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
