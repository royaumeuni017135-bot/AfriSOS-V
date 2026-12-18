import React, { useState } from 'react';
import { X, Plus, Trash2, ArrowUp, ArrowDown, Save } from 'lucide-react';
import { uploadShopImage, saveShowcase } from './showcaseActions';
import { DEFAULT_POSTERS, MAX_SHOWCASE_ITEMS, SHOWCASE_TARGETS, Showcase, ShowcaseItem, safeImageUrl } from '../../config/boutiqueShowcase';

interface Props {
  isOpen: boolean;
  initial: Showcase;
  onClose: () => void;
}

const FIELD = 'w-full min-h-[44px] rounded-xl px-3 text-sm bg-[var(--card)] text-[var(--text-primary)] border border-[var(--card-border)]';

/** Éditeur de la vitrine (Fondateur seulement). Les règles Firestore n'autorisent l'écriture qu'au Fondateur. */
export const ShopShowcaseEditor: React.FC<Props> = ({ isOpen, initial, onClose }) => {
  const [draft, setDraft] = useState<Showcase>(initial.items.length > 0 ? initial : { ...initial, items: DEFAULT_POSTERS });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const setItem = (i: number, patch: Partial<ShowcaseItem>) =>
    setDraft((d) => ({ ...d, items: d.items.map((it, k) => (k === i ? { ...it, ...patch } : it)) }));
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.items.length) return d;
      const items = d.items.slice();
      [items[i], items[j]] = [items[j], items[i]];
      return { ...d, items };
    });
  const pickFile = (apply: (url: string) => void) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      setMsg('Téléversement…');
      const r = await uploadShopImage(f);
      if (r.ok) { apply(r.url); setMsg('Image prête : appuie sur Enregistrer.'); } else setMsg((r as any).error);
    };
    inp.click();
  };
  const add = () =>
    setDraft((d) => d.items.length >= MAX_SHOWCASE_ITEMS ? d : ({ ...d, items: [...d.items, { id: `it${Date.now()}`, title: 'Nouvel article', subtitle: '', tag: '🔥 Tendance', imageUrl: '', target: 'avatars' }] }));

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      await saveShowcase(draft);
      setMsg('Vitrine enregistrée.');
      setTimeout(onClose, 600);
    } catch {
      setMsg("Enregistrement impossible. Vérifie que tu es connecté en Fondateur et que les règles Firestore sont publiées.");
    } finally { setSaving(false); }
  };

  return (
    <div data-desktop-overlay="true" data-testid="showcase-editor" className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Modifier la vitrine" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg,#0E0E0E)] text-[var(--text-primary)] border border-[var(--gold)]/50 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 p-4 bg-[var(--card)] border-b border-[var(--card-border)]">
          <h2 className="text-sm font-black">Modifier la vitrine</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[var(--text-secondary)]">Titre du bandeau</label>
            <input className={FIELD} maxLength={60} value={draft.bannerTitle} onChange={(e) => setDraft({ ...draft, bannerTitle: e.target.value })} data-testid="showcase-banner-title" />
            <label className="block text-xs font-bold text-[var(--text-secondary)]">Texte du bandeau</label>
            <input className={FIELD} maxLength={140} value={draft.bannerText} onChange={(e) => setDraft({ ...draft, bannerText: e.target.value })} />
          </div>

          <div className="space-y-2" data-testid="showcase-tile-images">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--gold)]">Image de chaque rayon</p>
            {SHOWCASE_TARGETS.map((t) => (
              <div key={t.id} className="space-y-1">
                <label className="block text-xs font-bold text-[var(--text-secondary)]">{t.label}</label>
                <input className={FIELD} maxLength={600} placeholder="https://… (facultatif)" value={draft.tileImages?.[t.id] || ''} onChange={(e) => setDraft({ ...draft, tileImages: { ...(draft.tileImages || {}), [t.id]: e.target.value } })} />
                <button type="button" onClick={() => pickFile((u) => setDraft((d) => ({ ...d, tileImages: { ...(d.tileImages || {}), [t.id]: u } })))} className="w-full min-h-[44px] rounded-xl border border-[var(--gold)]/60 text-[var(--gold)] text-xs font-bold cursor-pointer">📷 Choisir une image sur mon téléphone</button>
                {draft.tileImages?.[t.id] && <img src={draft.tileImages[t.id]} alt="" className="h-16 w-full object-cover rounded-lg" referrerPolicy="no-referrer" />}
                {draft.tileImages?.[t.id] && !safeImageUrl(draft.tileImages[t.id]) && <p className="text-xs text-red-400">Adresse refusée : https:// obligatoire</p>}
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--gold)]">Articles tendance ({draft.items.length}/{MAX_SHOWCASE_ITEMS})</p>
            {draft.items.length === 0 && <p className="text-xs text-[var(--text-secondary)]">Aucun article : la Boutique montre alors automatiquement ses rayons ouverts.</p>}
            {draft.items.map((it, i) => (
              <div key={it.id} className="p-3 rounded-2xl bg-[var(--card)] border border-[var(--card-border)] space-y-2" data-testid="showcase-item">
                <input className={FIELD} maxLength={40} placeholder="Titre" value={it.title} onChange={(e) => setItem(i, { title: e.target.value })} />
                <input className={FIELD} maxLength={90} placeholder="Sous-titre" value={it.subtitle} onChange={(e) => setItem(i, { subtitle: e.target.value })} />
                <input className={FIELD} maxLength={16} placeholder="Étiquette (ex : 🔥 Tendance, Nouveau)" value={it.tag} onChange={(e) => setItem(i, { tag: e.target.value })} />
                <input className={FIELD} maxLength={600} placeholder="Image : adresse https://… (facultatif)" value={it.imageUrl} onChange={(e) => setItem(i, { imageUrl: e.target.value })} />
                <button type="button" onClick={() => pickFile((u) => setItem(i, { imageUrl: u }))} className="w-full min-h-[44px] rounded-xl border border-[var(--gold)]/60 text-[var(--gold)] text-xs font-bold cursor-pointer">📷 Choisir une image sur mon téléphone</button>
                <div className="flex items-center gap-2 flex-wrap" data-testid="showcase-color">
                  <span className="text-xs font-bold text-[var(--text-secondary)]">Couleur du titre :</span>
                  {[['#FFFFFF', 'Blanc'], ['#D4AF37', 'Or'], ['#111111', 'Noir']].map(([c, n]) => (
                    <button key={c} type="button" aria-label={n} onClick={() => setItem(i, { textColor: c })} className="w-11 h-11 rounded-full cursor-pointer border-2" style={{ background: c, borderColor: (it.textColor || '#FFFFFF').toUpperCase() === c ? '#D4AF37' : '#888' }} />
                  ))}
                  <input type="color" aria-label="Autre couleur" value={it.textColor || '#FFFFFF'} onChange={(e) => setItem(i, { textColor: e.target.value.toUpperCase() })} className="w-11 h-11 rounded-full cursor-pointer bg-transparent" />
                </div>
                {it.imageUrl && !safeImageUrl(it.imageUrl) && <p className="text-xs text-red-400">Adresse refusée : elle doit commencer par https://</p>}
                <select className={FIELD} value={it.target} onChange={(e) => setItem(i, { target: e.target.value as ShowcaseItem['target'] })}>
                  {SHOWCASE_TARGETS.map((t) => <option key={t.id} value={t.id}>Ouvre : {t.label}</option>)}
                </select>
                <div className="flex gap-2">
                  <button type="button" onClick={() => move(i, -1)} aria-label="Monter" className="min-h-[44px] flex-1 rounded-xl border border-[var(--card-border)] flex items-center justify-center cursor-pointer"><ArrowUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => move(i, 1)} aria-label="Descendre" className="min-h-[44px] flex-1 rounded-xl border border-[var(--card-border)] flex items-center justify-center cursor-pointer"><ArrowDown className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, k) => k !== i) }))} aria-label="Supprimer" className="min-h-[44px] flex-1 rounded-xl border border-red-500/50 text-red-400 flex items-center justify-center cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
            <button type="button" onClick={add} disabled={draft.items.length >= MAX_SHOWCASE_ITEMS} data-testid="showcase-add" className="w-full min-h-[48px] rounded-2xl border border-dashed border-[var(--gold)]/60 text-[var(--gold)] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"><Plus className="w-4 h-4" /> Ajouter un article tendance</button>
          </div>

          {msg && <p className="text-xs font-semibold text-[var(--gold)]" role="status">{msg}</p>}
          <button type="button" onClick={save} disabled={saving} data-testid="showcase-save" className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-black font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"><Save className="w-4 h-4" />{saving ? 'Enregistrement…' : 'Enregistrer la vitrine'}</button>
        </div>
      </div>
    </div>
  );
};
