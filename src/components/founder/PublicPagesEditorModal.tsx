import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { auth } from '../../config/firebase';

interface PageRow {
  path: string; customized: boolean; title: string; description: string; heading: string; bodyText: string;
  original: { title: string; description: string; heading: string; bodyText: string };
}

async function call(method: 'GET' | 'POST', body?: unknown): Promise<any> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Non connecté');
  const token = await u.getIdToken();
  const res = await fetch('/api/founder/seo-pages', {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'Erreur');
  return data;
}

const inputCls = 'w-full rounded-xl bg-white/5 light:bg-black/5 border border-white/15 light:border-black/15 px-3 py-2.5 text-xs text-white light:text-[#171513] outline-none focus:border-[#D4AF37]';

/** Éditeur des textes d'une page publique (lue par Google). Texte simple, enregistré côté serveur. */
export const PublicPagesEditorModal: React.FC<{ path: string; label: string; onClose: () => void }> = ({ path, label, onClose }) => {
  const [row, setRow] = useState<PageRow | null>(null);
  const [heading, setHeading] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const fill = (r: PageRow) => { setRow(r); setHeading(r.heading); setTitle(r.title); setDescription(r.description); setBodyText(r.bodyText); };

  const load = useCallback(async () => {
    setError('');
    try {
      const d = await call('GET');
      const r = (d.pages as PageRow[]).find((p) => p.path === path);
      if (!r) throw new Error('Page introuvable.');
      fill(r);
    } catch (e: any) { setError(e?.message || 'Erreur'); }
  }, [path]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    setBusy(true); setMsg(''); setError('');
    try {
      await call('POST', { path, title, description, heading, bodyText });
      await load();
      setMsg('Enregistré. La page publique est à jour (jusqu\'à une minute).');
    } catch (e: any) { setError(e?.message || 'Erreur'); }
    finally { setBusy(false); }
  };

  const reset = async () => {
    if (!window.confirm('Revenir au texte d\'origine de cette page ?')) return;
    setBusy(true); setMsg(''); setError('');
    try {
      await call('POST', { path, reset: true });
      await load();
      setMsg('Texte d\'origine remis.');
    } catch (e: any) { setError(e?.message || 'Erreur'); }
    finally { setBusy(false); }
  };

  const openPage = () => { try { window.open(path, '_blank', 'noopener'); } catch { window.location.assign(path); } };

  return createPortal(
    <div
      data-testid="public-page-editor"
      data-desktop-overlay="true"
      className="fixed inset-0 z-[10001] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0B0B0C] light:bg-white border border-[#D4AF37]/40 p-5 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white light:text-[#171513]">Modifier : {label}</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" data-testid="public-page-editor-close" className="p-2 rounded-full bg-white/10 light:bg-black/5 text-white light:text-[#171513] cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        {!row && !error && <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" /></div>}
        {error && <p data-testid="public-page-editor-error" className="text-[11px] font-bold text-red-400 light:text-red-700">{error}</p>}

        {row && (
          <>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              {row.customized ? 'Cette page utilise ton texte.' : 'Cette page utilise le texte d\'origine. Modifie-le puis enregistre.'}
            </p>
            <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513]">Titre de la page
              <input data-testid="seo-edit-heading" className={`${inputCls} mt-1`} value={heading} maxLength={120} onChange={(e) => setHeading(e.target.value)} />
            </label>
            <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513]">Titre affiché sur Google
              <input data-testid="seo-edit-title" className={`${inputCls} mt-1`} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513]">Description sous le titre sur Google
              <textarea data-testid="seo-edit-description" rows={3} className={`${inputCls} mt-1`} value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
            </label>
            <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513]">Texte de la page
              <textarea data-testid="seo-edit-body" rows={14} className={`${inputCls} mt-1 font-mono leading-relaxed`} value={bodyText} maxLength={12000} onChange={(e) => setBodyText(e.target.value)} />
            </label>
            <p className="text-[10px] leading-relaxed text-gray-500 light:text-[#6B6661]">
              Écris simplement : <b>## Titre</b> pour un titre, <b>- </b> pour une liste, <b>1. </b> pour des étapes, <b>**gras**</b>, <b>[texte](/faq)</b> pour un lien, une ligne vide pour un nouveau paragraphe, et <b>[[AVERTISSEMENT]]</b> pour l'encadré « Important ».
            </p>
            {msg && <p data-testid="public-page-editor-msg" className="text-[11px] font-bold text-emerald-400 light:text-emerald-700">{msg}</p>}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" data-testid="seo-edit-save" disabled={busy} onClick={save} className="min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer disabled:opacity-50">{busy ? 'Un instant…' : 'Enregistrer'}</button>
              <button type="button" data-testid="seo-edit-view" onClick={openPage} className="min-h-[44px] rounded-xl bg-white/10 light:bg-black/5 text-white light:text-[#171513] text-xs font-black cursor-pointer">Voir la page</button>
            </div>
            {row.customized && (
              <button type="button" data-testid="seo-edit-reset" disabled={busy} onClick={reset} className="w-full min-h-[40px] rounded-xl border border-white/15 light:border-black/15 text-gray-300 light:text-[#171513] text-[11px] font-bold cursor-pointer disabled:opacity-50">Revenir au texte d'origine</button>
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
};
