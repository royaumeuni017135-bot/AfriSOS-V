import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { Search, Plus, RefreshCw, MapPin, Clock, PackageSearch, PackageCheck, MessageCircle, Share2, X, ImagePlus, Trash2 } from 'lucide-react';
import { MediaUploadService } from '../../services/MediaUploadService';
import { PageHeader } from '../Navigation/PageHeader';
import { InfoBubble } from '../ui/InfoBubble';
import { useAuth } from '../../context/AuthContext';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import { CITY_PRESETS } from '../../data/locations';

type LostFoundType = 'LOST' | 'FOUND';
type LostFoundItem = {
  id: string; type: LostFoundType; category: string; title: string; description: string;
  city: string; district: string; eventDate?: string; placeHint?: string; createdAt: string | null; updatedAt: string | null;
  status: string; photoUrls?: string[]; tips?: Array<{ id: string; message: string; createdAt?: string | null }>;
};

const CATEGORY_LABELS: Record<string, string> = {
  TELEPHONE: 'Téléphone', DOCUMENTS: 'Documents', CLES: 'Clés', SAC: 'Sac',
  PORTEFEUILLE: 'Portefeuille', VETEMENTS: 'Vêtements', AUTRE: 'Autre objet'
};

export const LostFoundView: React.FC<{ onBack: () => void; onNotify?: (message: string) => void; defaultCity?: string }> = ({ onBack, onNotify, defaultCity = '' }) => {
  const { firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [myItems, setMyItems] = useState<LostFoundItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'browse' | 'mine'>('browse');
  const [typeFilter, setTypeFilter] = useState<'ALL' | LostFoundType>('ALL');
  const [cityFilter, setCityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [tipTarget, setTipTarget] = useState<LostFoundItem | null>(null);
  const [tipMessage, setTipMessage] = useState('');
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [form, setForm] = useState({ type: 'LOST' as LostFoundType, category: 'AUTRE', title: '', description: '', eventDate: '', placeHint: '', city: defaultCity, district: '' });

  const getToken = useCallback(async () => {
    if (!firebaseUser) return null;
    try { return await firebaseUser.getIdToken(); } catch { return null; }
  }, [firebaseUser]);

  const refresh = useCallback(async () => {
    if (isGuest || !firebaseUser) { setItems([]); setMyItems([]); return; }
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Connexion requise.');
      const response = await fetch('/api/lost-found', { headers: { Authorization: 'Bearer ' + token } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || 'Impossible de charger les annonces.');
      setItems(Array.isArray(data.items) ? data.items : []);
      setMyItems(Array.isArray(data.myItems) ? data.myItems : []);
    } catch (error: any) { onNotifyRef.current?.(error?.message || 'Impossible de charger les annonces.'); }
    finally { setLoading(false); }
  }, [isGuest, firebaseUser, getToken]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (defaultCity) setForm(current => current.city ? current : { ...current, city: defaultCity }); }, [defaultCity]);
  useEffect(() => {
    if (loading || (!items.length && !myItems.length)) return;
    let itemId = '';
    try {
      itemId = sessionStorage.getItem('afrisos_lost_found_focus') || '';
      if (itemId) sessionStorage.removeItem('afrisos_lost_found_focus');
    } catch { /* sessionStorage indisponible */ }
    if (!itemId) return;
    setFocusedItemId(itemId);
    if (myItems.some(item => item.id === itemId)) setTab('mine');
    else if (items.some(item => item.id === itemId)) setTab('browse');
  }, [loading, items, myItems]);

  const visibleItems = useMemo(() => items.filter(item =>
    (typeFilter === 'ALL' || item.type === typeFilter) &&
    (!cityFilter || item.city.toLowerCase().includes(cityFilter.toLowerCase())) &&
    (!search || (item.title + ' ' + item.description + ' ' + item.category).toLowerCase().includes(search.toLowerCase()))
  ), [items, typeFilter, cityFilter, search]);

  const submitAnnouncement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isGuest || !firebaseUser) { triggerAuthRequiredModal('Connecte-toi pour publier une annonce.'); return; }
    if (!assertEmailVerifiedForAction()) return;
    setBusy(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/lost-found', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ ...form, photoUrls })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || 'Impossible de publier cette annonce.');
      setCreateOpen(false);
      setForm({ type: 'LOST', category: 'AUTRE', title: '', description: '', eventDate: '', placeHint: '', city: defaultCity, district: '' });
      setPhotoUrls([]);
      onNotify?.(data.message || 'Annonce publiée.');
      await refresh();
      setTab('mine');
    } catch (error: any) { onNotify?.(error?.message || 'Erreur réseau.'); }
    finally { setBusy(false); }
  };

  const handleObjectPhotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).filter(file => file.type.startsWith('image/'));
    event.target.value = '';
    if (!files.length) return;
    const remaining = Math.max(0, 3 - photoUrls.length);
    if (!remaining) { onNotify?.('Maximum 3 photos par annonce.'); return; }
    setUploadingPhotos(true);
    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, remaining)) {
        const result = await MediaUploadService.uploadFile(file, 'announcements/images');
        if (!result.success || !result.mediaUrl) throw new Error(result.error || "Échec de l'envoi d'une photo.");
        uploaded.push(result.mediaUrl);
      }
      setPhotoUrls(current => [...current, ...uploaded].slice(0, 3));
      onNotify?.('Photos ajoutées à l’annonce.');
    } catch (error: any) {
      onNotify?.(error?.message || "Impossible d'ajouter les photos.");
    } finally { setUploadingPhotos(false); }
  };

  const sendTip = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!tipTarget || isGuest || !firebaseUser) return;
    if (!assertEmailVerifiedForAction()) return;
    setBusy(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/lost-found/' + encodeURIComponent(tipTarget.id) + '/tip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ message: tipMessage })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || 'Impossible de transmettre le message.');
      setTipTarget(null); setTipMessage('');
      onNotify?.(data.message || 'Message transmis en privé.');
    } catch (error: any) { onNotify?.(error?.message || 'Erreur réseau.'); }
    finally { setBusy(false); }
  };

  const closeAnnouncement = async (item: LostFoundItem) => {
    if (!window.confirm('Clôturer cette annonce ? Elle ne sera plus visible dans les annonces actives.')) return;
    try {
      const token = await getToken();
      const response = await fetch('/api/lost-found/' + encodeURIComponent(item.id) + '/close', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || 'Impossible de clôturer.');
      onNotify?.(data.message || 'Annonce clôturée.');
      await refresh();
    } catch (error: any) { onNotify?.(error?.message || 'Erreur réseau.'); }
  };

  const shareItem = async (item: LostFoundItem) => {
    const text = ['AfriSOS — ' + (item.type === 'LOST' ? 'Objet perdu' : 'Objet trouvé'), item.title, CATEGORY_LABELS[item.category] || item.category, item.city + ' — ' + item.district, item.eventDate ? 'Date : ' + item.eventDate : '', item.placeHint ? 'Repère public : ' + item.placeHint : '', item.description, 'Réponds dans AfriSOS. Ne publie pas de numéro ou d’adresse personnelle.'].join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'AfriSOS — Objets perdus et retrouvés', text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); onNotify?.('Annonce copiée pour partage.'); }
    } catch (error: any) { if (error?.name !== 'AbortError') onNotify?.('Partage indisponible.'); }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] light:bg-[#FAF7F0] text-white light:text-[#171513] pb-24">
      <PageHeader
        title="Objets perdus et retrouvés"
        subtitle="L’entraide de proximité, quartier par quartier."
        icon={PackageSearch}
        onBack={onBack}
        className="mx-0 mt-0 rounded-none mb-0"
        rightAction={
          <button type="button" onClick={() => void refresh()} disabled={loading} aria-label="Actualiser les annonces" className="w-10 h-10 rounded-xl border border-white/15 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-50">
            <RefreshCw className={loading ? 'w-4 h-4 animate-spin' : 'w-4 h-4'} />
          </button>
        }
      />
      <div className="max-w-[720px] mx-auto p-4 space-y-4">

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100 light:text-amber-900">
          Ne publie jamais de numéro de téléphone, code secret, pièce d’identité, adresse exacte ou détail permettant de détourner un objet. Les réponses sont transmises en privé.
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setTab('browse')} className={'rounded-xl py-2.5 text-xs font-bold border ' + (tab === 'browse' ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-white/5 border-white/10 light:bg-white light:border-[#E5E0D5]')}>Annonces ({items.length})</button>
          <button type="button" onClick={() => setTab('mine')} className={'rounded-xl py-2.5 text-xs font-bold border ' + (tab === 'mine' ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-white/5 border-white/10 light:bg-white light:border-[#E5E0D5]')}>Mes annonces ({myItems.length})</button>
        </div>

        {tab === 'browse' && <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un objet…" className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] text-xs" /></div>
            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as any)} aria-label="Type d’annonce" className="px-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] text-xs"><option value="ALL">Tout</option><option value="LOST">Perdus</option><option value="FOUND">Trouvés</option></select>
          </div>
          <input value={cityFilter} onChange={e => setCityFilter(e.target.value)} placeholder="Filtrer par commune ou ville" className="w-full px-3 py-2.5 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] text-xs" />
          {loading ? <div className="p-8 text-center text-xs text-gray-400">Chargement…</div> : visibleItems.length === 0 ? <div className="p-8 rounded-2xl border border-white/10 light:border-[#E5E0D5] text-center text-xs text-gray-400">Aucune annonce pour ces critères. Tu peux publier une annonce si tu as perdu ou trouvé un objet.</div> : visibleItems.map(item => <article key={item.id} className={'p-4 rounded-2xl border bg-white/5 light:bg-white space-y-2 ' + (focusedItemId === item.id ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/30' : 'border-white/10 light:border-[#E5E0D5]')}>
            <div className="flex items-start gap-2"><div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center shrink-0">{item.type === 'LOST' ? <PackageSearch className="w-5 h-5" /> : <PackageCheck className="w-5 h-5" />}</div><div className="flex-1 min-w-0"><div className="text-[10px] font-bold uppercase text-[#D4AF37]">{item.type === 'LOST' ? 'Objet perdu' : 'Objet trouvé'} · {CATEGORY_LABELS[item.category] || item.category}</div><h2 className="text-sm font-black">{item.title}</h2></div></div>
            <p className="text-xs leading-relaxed text-gray-300 light:text-[#4A4642]">{item.description}</p>{item.eventDate ? <p className="text-[10px] text-gray-400">Date de l’événement : {new Date(item.eventDate + "T12:00:00").toLocaleDateString("fr-FR")}</p> : null}{item.placeHint ? <p className="text-[11px] text-gray-400 light:text-[#6B6256]">Repère public : {item.placeHint}</p> : null}{item.photoUrls?.length ? <div className="grid grid-cols-3 gap-2">{item.photoUrls.slice(0, 3).map((url, index) => <img key={url + index} src={url} alt="Photo de l’objet" loading="lazy" className="w-full aspect-square object-cover rounded-xl border border-white/10 light:border-[#E5E0D5]" />)}</div> : null}
            <div className="flex flex-wrap gap-3 text-[10px] text-gray-400"><span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{item.city} — {item.district}</span><span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR') : 'Date inconnue'}</span></div>
            <div className="flex gap-2 pt-2 border-t border-white/10 light:border-[#E5E0D5]"><button type="button" onClick={() => setTipTarget(item)} className="flex-1 rounded-xl bg-[#D4AF37] text-black py-2.5 text-xs font-black inline-flex justify-center items-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" />{item.type === 'FOUND' ? "J’ai des éléments pour l’identifier" : "Transmettre une information"}</button><button type="button" onClick={() => void shareItem(item)} aria-label="Partager l’annonce" className="px-3 rounded-xl border border-white/15 light:border-[#E5E0D5]"><Share2 className="w-4 h-4" /></button></div>
          </article>)}
        </div>}

        {tab === 'mine' && <div className="space-y-3">{myItems.length === 0 ? <div className="p-8 rounded-2xl border border-white/10 light:border-[#E5E0D5] text-center text-xs text-gray-400">Tu n’as pas encore publié d’annonce.</div> : myItems.map(item => <article key={item.id} className="p-4 rounded-2xl border border-white/10 light:border-[#E5E0D5] bg-white/5 light:bg-white space-y-2"><div className="flex justify-between gap-2"><div><span className="text-[10px] font-bold text-[#D4AF37]">{item.type === 'LOST' ? 'OBJET PERDU' : 'OBJET TROUVÉ'}</span><h3 className="text-sm font-black">{item.title}</h3></div><span className="text-[10px] font-bold">{item.status === 'OPEN' ? 'ACTIVE' : 'CLÔTURÉE'}</span></div><p className="text-xs">{item.city} — {item.district}</p>{item.eventDate ? <p className="text-[10px] text-gray-400">Date : {new Date(item.eventDate + "T12:00:00").toLocaleDateString("fr-FR")}</p> : null}{item.placeHint ? <p className="text-[11px] text-gray-400">Repère public : {item.placeHint}</p> : null}{item.photoUrls?.length ? <div className="grid grid-cols-3 gap-2">{item.photoUrls.slice(0, 3).map((url, index) => <img key={url + index} src={url} alt="Photo de l’objet" loading="lazy" className="w-full aspect-square object-cover rounded-lg" />)}</div> : null}{item.tips?.length ? <div className="space-y-2"><p className="text-[11px] font-bold">{item.type === 'FOUND' ? 'Demandes de vérification reçues' : 'Informations reçues'} ({item.tips.length})</p>{item.tips.map(t => <div key={t.id} className="p-2 rounded-lg bg-black/10 text-xs">{t.message}</div>)}</div> : null}{item.status === 'OPEN' && <button type="button" onClick={() => void closeAnnouncement(item)} className="px-3 py-2 rounded-xl border border-emerald-500/40 text-emerald-300 light:text-emerald-800 text-xs font-bold">Clôturer l’annonce</button>}</article>)}</div>}

        <button type="button" onClick={() => { if (isGuest || !firebaseUser) { triggerAuthRequiredModal('Connecte-toi pour publier une annonce.'); return; } if (!assertEmailVerifiedForAction()) return; setCreateOpen(true); }} className="fixed right-4 bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] z-30 w-14 h-14 rounded-full bg-amber-500 text-black shadow-xl flex items-center justify-center border-2 border-amber-300/70" aria-label="Publier une annonce"><Plus className="w-6 h-6" /></button>
      </div>

      {createOpen && <div className="fixed inset-0 z-[9000] bg-black/75 flex items-center justify-center p-3"><form onSubmit={submitAnnouncement} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#141414] light:bg-white text-white light:text-[#171513] p-4 space-y-3 border border-[#D4AF37]/40">
        <div className="flex items-center justify-between"><h2 className="font-black text-sm">Publier une annonce</h2><button type="button" onClick={() => setCreateOpen(false)} aria-label="Fermer"><X className="w-5 h-5" /></button></div>
        <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-bold">Type<select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as LostFoundType }))} className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5]"><option value="LOST">J’ai perdu</option><option value="FOUND">J’ai trouvé</option></select></label><label className="text-[11px] font-bold">Catégorie<select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5]">{Object.entries(CATEGORY_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
        <label className="block text-[11px] font-bold">Titre<input required minLength={3} maxLength={80} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ex. Sac noir oublié dans un gbaka" className="mt-1 w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label>
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-bold"><label htmlFor="lost-found-description">Description de l’objet</label><InfoBubble title="Que faut-il décrire ?" variant="icon"><p>Indique les caractéristiques générales : type, couleur, marque si utile et circonstances. Garde volontairement un détail distinctif privé pour vérifier le véritable propriétaire.</p></InfoBubble></div>
          <textarea id="lost-found-description" required minLength={15} maxLength={700} rows={4} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Décris l’objet, son apparence et les circonstances de la perte ou de la découverte. Ne révèle aucun code ni donnée privée." className="w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1"><div className="flex items-center gap-2 text-[11px] font-bold"><label htmlFor="lost-found-event-date">Date de perte / découverte <span className="font-normal text-gray-400">(facultatif)</span></label><InfoBubble title="Quelle date choisir ?" variant="icon"><p>Indique le jour où tu as perdu ou découvert l’objet. Si tu ne connais pas la date exacte, laisse ce champ vide.</p></InfoBubble></div><input id="lost-found-event-date" type="date" max={new Date().toISOString().slice(0, 10)} value={form.eventDate} onChange={e => setForm(f => ({ ...f, eventDate: e.target.value }))} className="w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></div>
          <div className="space-y-1"><div className="flex items-center gap-2 text-[11px] font-bold"><label htmlFor="lost-found-place-hint">Repère public <span className="font-normal text-gray-400">(facultatif)</span></label><InfoBubble title="Quel lieu indiquer ?" variant="icon"><p>Donne un repère public et approximatif : marché, gare, rue principale ou établissement connu. N’indique ni adresse privée, ni numéro de domicile, ni position exacte d’une personne.</p></InfoBubble></div><input id="lost-found-place-hint" maxLength={100} value={form.placeHint} onChange={e => setForm(f => ({ ...f, placeHint: e.target.value }))} placeholder="Ex. près du marché de Cocody" className="w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></div>
        </div>
        <div className="space-y-2 rounded-xl border border-[#D4AF37]/25 p-3">
          <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-[11px] font-bold"><span>Photos de l’objet <span className="font-normal text-gray-400">(facultatif)</span></span><InfoBubble title="Quelles photos ajouter ?" variant="icon"><p>Tu peux ajouter jusqu’à 3 photos :</p><ul className="list-disc pl-4 space-y-1"><li>Photo 1 : vue générale de l’objet.</li><li>Photo 2 : autre angle ou couleur.</li><li>Photo 3 : détail visible mais non confidentiel.</li></ul><p>Évite les documents d’identité, coordonnées, codes, numéros de série et signes distinctifs à garder privés pour vérifier le propriétaire.</p></InfoBubble></div><span className="text-[10px] text-gray-400 tabular-nums">{photoUrls.length}/3</span></div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map(index => photoUrls[index] ? (
              <div key={index} className="relative">
                <img src={photoUrls[index]} alt={'Photo de l’objet ' + (index + 1)} className="w-full aspect-square object-cover rounded-xl border border-white/10" />
                <button type="button" onClick={() => setPhotoUrls(current => current.filter((_, i) => i !== index))} aria-label={'Retirer la photo ' + (index + 1)} className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/80 text-white flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ) : (
              <label key={index} className="aspect-square rounded-xl border border-dashed border-[#D4AF37]/60 bg-white/5 light:bg-[#FAF7F0] flex flex-col items-center justify-center gap-1 text-[10px] font-bold text-gray-400 cursor-pointer">
                <Plus className="w-5 h-5 text-[#D4AF37]" />
                <span>Photo {index + 1}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingPhotos || photoUrls.length >= 3} onChange={handleObjectPhotos} className="sr-only" />
              </label>
            ))}
          </div>
          {uploadingPhotos && <p className="text-[10px] text-[#D4AF37]">Envoi des photos en cours…</p>}
          <p className="text-[10px] leading-relaxed text-amber-300 light:text-amber-800">Ne photographie pas de document personnel, code, numéro de série ou détail secret. Pour un objet trouvé, garde un signe distinctif privé afin de vérifier le propriétaire.</p>
        </div>
        <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-bold">Commune / ville<select required value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value, district: '' }))} className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs"><option value="">Choisir</option>{CITY_PRESETS.map(city => <option key={city.id} value={city.name}>{city.name}</option>)}</select></label><label className="text-[11px] font-bold">Quartier<input required minLength={2} maxLength={80} value={form.district} onChange={e => setForm(f => ({ ...f, district: e.target.value }))} placeholder="Quartier uniquement" className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label></div>
        <p className="text-[10px] text-amber-300 light:text-amber-800">Les coordonnées personnelles ne seront jamais affichées. Les réponses arrivent dans tes annonces.</p>
        <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-black text-xs disabled:opacity-50">{busy ? 'Publication…' : 'Publier'}</button>
      </form></div>}

      {tipTarget && <div className="fixed inset-0 z-[9001] bg-black/75 flex items-center justify-center p-3"><form onSubmit={sendTip} className="w-full max-w-md rounded-2xl bg-[#141414] p-4 text-white space-y-3 border border-white/15"><div className="flex justify-between items-center"><h2 className="text-sm font-black">{tipTarget.type === 'FOUND' ? "Vérifier la propriété de l’objet" : "Transmettre une information"} · {tipTarget.title}</h2><button type="button" onClick={() => setTipTarget(null)} aria-label="Fermer"><X className="w-5 h-5" /></button></div><p className="text-[11px] text-gray-400">{tipTarget.type === 'FOUND' ? "La réponse sera transmise en privé au déclarant. Décris des caractéristiques précises que seul le véritable propriétaire peut connaître. Ne transmets aucun code, document personnel ou argent." : "Ton message sera transmis en privé au déclarant. N’envoie pas de code, de pièce d’identité ou d’argent."}</p><textarea required minLength={10} maxLength={500} rows={4} value={tipMessage} onChange={e => setTipMessage(e.target.value)} placeholder={tipTarget.type === 'FOUND' ? "Décris les détails permettant de vérifier que l’objet t’appartient…" : "Explique ce que tu sais…"} className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs" /><button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-black text-xs">{busy ? 'Envoi…' : 'Envoyer en privé'}</button></form></div>}
    </div>
  );
};
