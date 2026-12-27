import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { Search, Plus, RefreshCw, MapPin, Clock, PackageSearch, PackageCheck, MessageCircle, Share2, X, ImagePlus, Trash2, Flag, Handshake } from 'lucide-react';
import { MediaUploadService } from '../../services/MediaUploadService';
import { PageHeader } from '../Navigation/PageHeader';
import { usePullToRefresh, RefreshRoundButton } from '../../hooks/usePullToRefresh';
import { InfoBubble } from '../ui/InfoBubble';
import { useAuth } from '../../context/AuthContext';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import { CITY_PRESETS } from '../../data/locations';

type LostFoundType = 'LOST' | 'FOUND';
type LostFoundItem = {
  id: string; type: LostFoundType; category: string; title: string; description: string;
  city: string; district: string; createdAt: string | null; updatedAt: string | null;
  status: string; photoUrls?: string[]; tips?: Array<{ id: string; message: string; createdAt?: string | null }>;
  eventDate?: string; placeHint?: string;
  meetupPlace?: string; returnFeedback?: 'OK' | 'PROBLEM' | null; returnedAt?: string | null;
  reportsCount?: number; reports?: Array<{ reason: string; createdAt: string }>;
};

const CATEGORY_LABELS: Record<string, string> = {
  TELEPHONE: 'Téléphone', DOCUMENTS: 'Documents', CLES: 'Clés', SAC: 'Sac',
  PORTEFEUILLE: 'Portefeuille', VETEMENTS: 'Vêtements', AUTRE: 'Autre objet'
};

export const LostFoundView: React.FC<{ onBack?: () => void; onNotify?: (message: string) => void; defaultCity?: string; isFounderView?: boolean }> = ({ onBack, onNotify, defaultCity = '', isFounderView = false }) => {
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
  const [returnTarget, setReturnTarget] = useState<LostFoundItem | null>(null);
  const [returnPlace, setReturnPlace] = useState('');
  const [returnFeedback, setReturnFeedback] = useState<'OK' | 'PROBLEM'>('OK');
  const [reportTarget, setReportTarget] = useState<LostFoundItem | null>(null);
  const [reportReason, setReportReason] = useState('');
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
      const response = await fetch(isFounderView ? '/api/lost-found?scope=founder' : '/api/lost-found', { headers: { Authorization: 'Bearer ' + token } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || 'Impossible de charger les annonces.');
      setItems(Array.isArray(data.items) ? data.items : []);
      setMyItems(Array.isArray(data.myItems) ? data.myItems : []);
    } catch (error: any) { onNotifyRef.current?.(error?.message || 'Impossible de charger les annonces.'); }
    finally { setLoading(false); }
  }, [isGuest, firebaseUser, getToken, isFounderView]);

  useEffect(() => { void refresh(); }, [refresh]);
  const { ref: pullRef, indicator: pullIndicator } = usePullToRefresh(refresh);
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
        body: JSON.stringify({ ...form, photoUrls: form.type === 'FOUND' ? photoUrls : [] })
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

  const handleFoundPhotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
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

  const submitReturn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!returnTarget) return;
    setBusy(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/lost-found/' + encodeURIComponent(returnTarget.id) + '/return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ meetupPlace: returnPlace, feedback: returnFeedback })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || "Impossible d'enregistrer la restitution.");
      setReturnTarget(null); setReturnPlace(''); setReturnFeedback('OK');
      onNotify?.(data.message || 'Objet marqué comme restitué.');
      await refresh();
    } catch (error: any) { onNotify?.(error?.message || 'Erreur réseau.'); }
    finally { setBusy(false); }
  };

  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reportTarget) return;
    setBusy(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/lost-found/' + encodeURIComponent(reportTarget.id) + '/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ reason: reportReason })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || "Impossible de transmettre ce signalement.");
      setReportTarget(null); setReportReason('');
      onNotify?.(data.message || 'Signalement transmis au Fondateur.');
    } catch (error: any) { onNotify?.(error?.message || 'Erreur réseau.'); }
    finally { setBusy(false); }
  };

  const shareItem = async (item: LostFoundItem) => {
    const text = ['AfriSOS — ' + (item.type === 'LOST' ? 'Objet perdu' : 'Objet trouvé'), item.title, CATEGORY_LABELS[item.category] || item.category, item.city + ' — ' + item.district, item.eventDate ? 'Date : ' + item.eventDate : '', item.placeHint ? 'Repère public : ' + item.placeHint : '', item.description, 'Réponds dans AfriSOS. Ne publie pas de numéro ou d’adresse personnelle.'].join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'AfriSOS — Objets perdus et retrouvés', text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); onNotify?.('Annonce copiée pour partage.'); }
    } catch (error: any) { if (error?.name !== 'AbortError') onNotify?.('Partage indisponible.'); }
  };

  if (isFounderView) {
    const founderItems = [...new Map([...items, ...myItems].map(item => [item.id, item])).values()];
    const lostCount = founderItems.filter(item => item.type === 'LOST').length;
    const foundCount = founderItems.filter(item => item.type === 'FOUND').length;
    const openCount = founderItems.filter(item => item.status === 'OPEN').length;
    const returnedCount = founderItems.filter(item => item.status === 'RETURNED').length;
    const reportedCount = founderItems.filter(item => (item.reportsCount || 0) > 0 || (item.reports?.length || 0) > 0).length;
    const founderVisibleItems = founderItems.filter(item =>
      (typeFilter === 'ALL' || item.type === typeFilter) &&
      (!cityFilter || item.city.toLowerCase().includes(cityFilter.toLowerCase())) &&
      (!search || (item.title + ' ' + item.description + ' ' + item.category + ' ' + item.city + ' ' + item.district).toLowerCase().includes(search.toLowerCase()))
    );

    return (
      <div ref={pullRef} className="w-full max-w-none space-y-5 pb-10 text-[#171513] dark:text-white" data-testid="founder-lost-found-center">
        {pullIndicator}
        <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/30 bg-white dark:bg-[#0C0F17] p-5 sm:p-6 shadow-xl">
          <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-[#D4AF37]/10 blur-2xl" />
          <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#A47D18] dark:text-[#D4AF37]">
                <PackageSearch className="h-7 w-7" />
              </div>
              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-black tracking-tight sm:text-2xl">Gestion des objets perdus & retrouvés</h1>
                  <span className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">Espace Fondateur</span>
                </div>
                <p className="max-w-2xl text-xs leading-relaxed text-[#6B6661] dark:text-gray-400">Vue de supervision des déclarations, des objets signalés et des échanges de vérification.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-[#FAF7F0] px-4 text-xs font-bold text-[#37322B] transition hover:border-[#D4AF37] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-gray-200">
                <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /> Actualiser
              </button>
              <button type="button" onClick={() => { if (isGuest || !firebaseUser) { triggerAuthRequiredModal('Connecte-toi pour publier une annonce.'); return; } if (!assertEmailVerifiedForAction()) return; setCreateOpen(true); }} className="min-h-[42px] rounded-xl bg-[#D4AF37] px-4 text-xs font-black text-black shadow-sm transition hover:brightness-105">
                Nouvelle déclaration
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            { label: 'Dossiers actifs', value: openCount, icon: Clock },
            { label: 'Objets restitués', value: returnedCount, icon: Handshake },
            { label: 'Signalements', value: reportedCount, icon: Flag },
            { label: 'Total (perdus / trouvés)', value: `${lostCount} / ${foundCount}`, icon: PackageSearch }
          ].map(stat => (
            <div key={stat.label} className="rounded-2xl border border-[#E5E0D5] bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0C0F17]">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#777067] dark:text-gray-400">{stat.label}</span>
                <stat.icon className={'h-4 w-4 ' + (stat.label === 'Signalements' && reportedCount > 0 ? 'text-rose-500' : 'text-[#A47D18] dark:text-[#D4AF37]')} />
              </div>
              <div className="text-2xl font-black tabular-nums">{stat.value}</div>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-[#E5E0D5] bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0C0F17]">
          <div className="mb-3 flex flex-col gap-3 lg:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A847B]" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher une déclaration, un objet, une commune…" className="min-h-[44px] w-full rounded-xl border border-[#E5E0D5] bg-[#FAF7F0] pl-10 pr-3 text-xs text-[#171513] outline-none focus:border-[#D4AF37] dark:border-white/10 dark:bg-black/30 dark:text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2 lg:w-[340px]">
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as any)} aria-label="Filtrer par type" className="min-h-[44px] rounded-xl border border-[#E5E0D5] bg-[#FAF7F0] px-3 text-xs dark:border-white/10 dark:bg-black/30 dark:text-white">
                <option value="ALL">Tous les types</option><option value="LOST">Objets perdus</option><option value="FOUND">Objets trouvés</option>
              </select>
              <input value={cityFilter} onChange={e => setCityFilter(e.target.value)} placeholder="Commune / ville" className="min-h-[44px] min-w-0 rounded-xl border border-[#E5E0D5] bg-[#FAF7F0] px-3 text-xs dark:border-white/10 dark:bg-black/30 dark:text-white" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE9DF] pt-3 dark:border-white/10">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setTab('browse')} className={`rounded-lg px-3 py-2 text-[11px] font-bold ${tab === 'browse' ? 'bg-[#D4AF37] text-black' : 'bg-[#F5F2EB] text-[#625B51] dark:bg-white/5 dark:text-gray-300'}`}>Toutes les déclarations ({founderItems.length})</button>
              <button type="button" onClick={() => setTab('mine')} className={`rounded-lg px-3 py-2 text-[11px] font-bold ${tab === 'mine' ? 'bg-[#D4AF37] text-black' : 'bg-[#F5F2EB] text-[#625B51] dark:bg-white/5 dark:text-gray-300'}`}>Mes déclarations ({myItems.length})</button>
            </div>
            <span className="text-[10px] text-[#777067] dark:text-gray-400">{loading ? 'Synchronisation…' : `${(tab === 'mine' ? myItems : founderVisibleItems).length} résultat(s)`}</span>
          </div>
        </section>

        <section className="space-y-3">
          {(tab === 'mine' ? myItems : founderVisibleItems).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D2C5] bg-white p-10 text-center dark:border-white/15 dark:bg-[#0C0F17]">
              <PackageSearch className="mx-auto mb-3 h-8 w-8 text-[#B59A55]" />
              <p className="text-sm font-bold">Aucune déclaration à afficher</p>
              <p className="mt-1 text-xs text-[#777067] dark:text-gray-400">Les dossiers apparaîtront ici dès qu’ils seront disponibles.</p>
            </div>
          ) : (tab === 'mine' ? myItems : founderVisibleItems).map(item => (
            <article key={item.id} className={`rounded-2xl border bg-white p-4 shadow-sm dark:bg-[#0C0F17] ${focusedItemId === item.id ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/30' : 'border-[#E5E0D5] dark:border-white/10'}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37]/10 text-[#A47D18] dark:text-[#D4AF37]">{item.type === 'LOST' ? <PackageSearch className="h-5 w-5" /> : <PackageCheck className="h-5 w-5" />}</div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="text-[9px] font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">{item.type === 'LOST' ? 'Objet perdu' : 'Objet trouvé'} · {CATEGORY_LABELS[item.category] || item.category}</span>
                    <span className={`rounded-full px-2 py-1 text-[9px] font-black ${item.status === 'OPEN' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : item.status === 'RETURNED' ? 'bg-teal-500/10 text-teal-700 dark:text-teal-400' : 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'}`}>{item.status === 'OPEN' ? 'ACTIF' : item.status === 'RETURNED' ? 'RESTITUÉ' : 'CLÔTURÉ'}</span>
                    {!!item.reportsCount && <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[9px] font-black text-rose-700 dark:text-rose-400"><Flag className="h-3 w-3" />{item.reportsCount} signalement{item.reportsCount > 1 ? 's' : ''}</span>}
                  </div>
                  <h2 className="text-sm font-black">{item.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#625B51] dark:text-gray-300">{item.description}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[10px] text-[#777067] dark:text-gray-400">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{item.city} · {item.district}</span>
                    {item.eventDate && <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(item.eventDate + 'T12:00:00').toLocaleDateString('fr-FR')}</span>}
                    {item.placeHint && <span>Repère : {item.placeHint}</span>}
                    <span>Déclaré le {item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR') : 'date inconnue'}</span>
                  </div>
                  {item.photoUrls?.length ? <div className="mt-3 grid max-w-md grid-cols-3 gap-2">{item.photoUrls.slice(0, 3).map((url, index) => <img key={url + index} src={url} alt={`Photo ${index + 1} de ${item.title}`} loading="lazy" className="aspect-square w-full rounded-xl border border-[#E5E0D5] object-cover dark:border-white/10" />)}</div> : null}
                  {item.status === 'RETURNED' && <div className={`mt-3 rounded-xl p-3 text-xs ${item.returnFeedback === 'PROBLEM' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-teal-500/10 text-teal-700 dark:text-teal-300'}`}>
                    <Handshake className="mr-1 inline h-3.5 w-3.5" />Remis en main propre — {item.meetupPlace || 'lieu non précisé'}{item.returnedAt ? ` · ${new Date(item.returnedAt).toLocaleDateString('fr-FR')}` : ''}
                    {item.returnFeedback === 'PROBLEM' && <span className="ml-1 font-bold">(souci signalé par le déclarant)</span>}
                  </div>}
                  {item.reports?.length ? <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/5 p-3"><p className="mb-2 text-[10px] font-black uppercase tracking-wide text-rose-700 dark:text-rose-400">Signalements · {item.reports.length}</p>{item.reports.map((r, i) => <p key={i} className="border-t border-rose-500/20 py-2 text-xs first:border-t-0">{r.reason}</p>)}</div> : null}
                  {item.tips?.length ? <div className="mt-3 rounded-xl bg-[#FAF7F0] p-3 dark:bg-black/20"><p className="mb-2 text-[10px] font-black uppercase tracking-wide">Échanges privés · {item.tips.length}</p>{item.tips.map(tip => <p key={tip.id} className="border-t border-[#E5E0D5] py-2 text-xs dark:border-white/10">{tip.message}</p>)}</div> : null}
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#EEE9DF] pt-3 dark:border-white/10">
                    {item.status === 'OPEN' && <button type="button" onClick={() => { setReturnTarget(item); setReturnPlace(''); setReturnFeedback('OK'); }} className="rounded-lg border border-teal-600/30 bg-teal-500/10 px-3 py-2 text-[10px] font-bold text-teal-800 dark:text-teal-300"><Handshake className="mr-1 inline h-3 w-3" />Objet restitué</button>}
                    {item.status === 'OPEN' && <button type="button" onClick={() => void closeAnnouncement(item)} className="rounded-lg border border-[#D8D2C5] px-3 py-2 text-[10px] font-bold text-[#625B51] dark:border-white/15 dark:text-gray-300">Clôturer sans suite</button>}
                    <button type="button" onClick={() => void shareItem(item)} className="rounded-lg border border-[#D8D2C5] px-3 py-2 text-[10px] font-bold text-[#625B51] dark:border-white/15 dark:text-gray-300"><Share2 className="mr-1 inline h-3 w-3" />Partager</button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>

        {createOpen && <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/75 p-3"><form onSubmit={submitAnnouncement} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-[#D4AF37]/40 bg-[#141414] p-4 text-white dark:bg-[#141414]">
          <div className="flex items-center justify-between"><h2 className="text-sm font-black">Nouvelle déclaration</h2><button type="button" onClick={() => setCreateOpen(false)} aria-label="Fermer"><X className="h-5 w-5" /></button></div>
          <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-bold">Type<select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as LostFoundType }))} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-2"><option value="LOST">Objet perdu</option><option value="FOUND">Objet trouvé</option></select></label><label className="text-[11px] font-bold">Catégorie<select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-2">{Object.entries(CATEGORY_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
          <label className="block text-[11px] font-bold">Titre<input required minLength={3} maxLength={80} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-2.5 text-xs" /></label>
          <label className="block text-[11px] font-bold">Description<textarea required minLength={15} maxLength={700} rows={4} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-2.5 text-xs" /></label>
          {form.type === 'FOUND' && <div className="space-y-2 rounded-xl border border-white/10 p-3"><div className="flex items-center justify-between"><span className="text-[11px] font-bold">Photos · {photoUrls.length}/3</span><InfoBubble title="Photos de l’objet" variant="icon"><p>Jusqu’à trois photos non sensibles. Conserve les détails distinctifs privés pour vérifier le propriétaire.</p></InfoBubble></div><div className="grid grid-cols-3 gap-2">{[0,1,2].map(index => photoUrls[index] ? <div key={index} className="relative"><img src={photoUrls[index]} alt={`Photo ${index + 1}`} className="aspect-square w-full rounded-lg object-cover" /><button type="button" onClick={() => setPhotoUrls(current => current.filter((_,i) => i !== index))} className="absolute right-1 top-1 rounded-full bg-black/80 p-1" aria-label="Retirer la photo"><Trash2 className="h-3.5 w-3.5" /></button></div> : <label key={index} className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#D4AF37]/50 text-[10px] text-gray-400">Photo {index + 1}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingPhotos || photoUrls.length >= 3} onChange={handleFoundPhotos} className="sr-only" /></label>)}</div>{uploadingPhotos && <p className="text-[10px] text-[#D4AF37]">Envoi en cours…</p>}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><label className="text-[11px] font-bold">Date de perte / découverte (facultatif)<input type="date" max={new Date().toISOString().slice(0, 10)} value={form.eventDate || ''} onChange={e => setForm(f => ({ ...f, eventDate: e.target.value }))} className="mt-1 w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label><label className="text-[11px] font-bold">Repère public (facultatif)<input maxLength={100} value={form.placeHint || ''} onChange={e => setForm(f => ({ ...f, placeHint: e.target.value }))} placeholder="Ex. près du marché" className="mt-1 w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label></div><div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-bold">Commune / ville<select required value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value, district: '' }))} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-2 text-xs"><option value="">Choisir</option>{CITY_PRESETS.map(city => <option key={city.id} value={city.name}>{city.name}</option>)}</select></label><label className="text-[11px] font-bold">Quartier<input required minLength={2} maxLength={80} value={form.district} onChange={e => setForm(f => ({ ...f, district: e.target.value }))} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-2 text-xs" /></label></div>
          <div className="flex gap-2 pt-1"><button type="button" onClick={() => setCreateOpen(false)} className="flex-1 rounded-xl border border-white/15 py-3 text-xs font-bold">Annuler</button><button type="submit" disabled={busy || uploadingPhotos} className="flex-1 rounded-xl bg-[#D4AF37] py-3 text-xs font-black text-black disabled:opacity-50">{busy ? 'Enregistrement…' : 'Enregistrer la déclaration'}</button></div>
        </form></div>}
      </div>
    );
  }

  return (
    <div ref={pullRef} className="min-h-screen bg-[#0A0A0A] light:bg-[#FAF7F0] text-white light:text-[#171513] pb-24">
      {pullIndicator}
      <PageHeader
        title="Objets perdus et retrouvés"
        subtitle="L’entraide de proximité, quartier par quartier."
        icon={PackageSearch}
        onBack={onBack || (() => {})}
        className="mx-0 mt-0 rounded-none mb-0"
        rightAction={
          <div className="flex items-center gap-2">
          <InfoBubble variant="icon" title="À quoi sert cette page ?" long testId="lost-found-page-help">
            <p>Cette page sert à publier un objet que tu as perdu ou trouvé, et à retrouver son propriétaire ou ton objet grâce à ton quartier.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Les annonces sont publiques : aucun numéro de téléphone, e-mail ni lien n’est accepté. Les échanges se font dans l’application.</li>
              <li>Pour un objet trouvé, tu peux ajouter jusqu’à 3 photos.</li>
              <li>AfriSOS facilite la mise en relation mais ne garantit pas que l’objet sera retrouvé.</li>
            </ul>
          </InfoBubble>
          <button type="button" onClick={() => void refresh()} disabled={loading} aria-label="Actualiser les annonces" className="w-10 h-10 rounded-xl border border-white/15 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-50">
            <RefreshCw className={loading ? 'w-4 h-4 animate-spin' : 'w-4 h-4'} />
          </button>
          </div>
        }
      />
      <div className="max-w-[720px] mx-auto p-4 space-y-4">

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100 light:text-amber-900">
          Ne publie jamais de numéro de téléphone, code secret, pièce d’identité, adresse exacte ou détail permettant de détourner un objet. Les réponses sont transmises en privé.
        </div>

        <InfoBubble variant="pill" label="Guide pratique" title="Guide pratique : objets perdus et trouvés" long testId="lost-found-guide">
          <p className="font-bold">J’ai perdu un objet</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Publie une annonce « Perdu » avec un titre clair, une description, la commune et le quartier. La date et le repère sont facultatifs.</li>
            <li>Garde pour toi un détail que seul le propriétaire connaît (numéro de série, marque cachée) pour vérifier une réponse.</li>
            <li>Pour un document officiel, une carte bancaire ou un téléphone : préviens aussi les autorités, ta banque ou ton opérateur.</li>
          </ul>
          <p className="font-bold">J’ai trouvé un objet</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Publie une annonce « Trouvé » avec jusqu’à 3 photos, sans montrer de numéro de série, de code ni de document personnel.</li>
            <li>Si l’objet semble précieux ou officiel, tu peux aussi le remettre à la police ou à la gendarmerie.</li>
          </ul>
          <p className="font-bold">Pour se remettre l’objet</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Échange dans l’application et fixe un lieu public, de jour, de préférence avec une autre personne.</li>
            <li>Ne verse jamais d’argent à l’avance. Signale toute annonce suspecte avec le bouton « Signaler un problème ».</li>
            <li>Quand c’est réglé, confirme la restitution de l’objet, ou clôture l’annonce sans suite.</li>
          </ul>
          <p>AfriSOS n’est pas un service de police : nous ne pouvons pas garantir qu’un objet sera retrouvé.</p>
        </InfoBubble>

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
            <p className="text-xs leading-relaxed text-gray-300 light:text-[#4A4642]">{item.description}</p>{item.photoUrls?.length ? <div className="grid grid-cols-3 gap-2">{item.photoUrls.slice(0, 3).map((url, index) => <img key={url + index} src={url} alt="Photo de l’objet" loading="lazy" className="w-full aspect-square object-cover rounded-xl border border-white/10 light:border-[#E5E0D5]" />)}</div> : null}
            <div className="flex flex-wrap gap-3 text-[10px] text-gray-400"><span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{item.city} — {item.district}</span><span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR') : 'Date inconnue'}</span></div>
            <div className="flex gap-2 pt-2 border-t border-white/10 light:border-[#E5E0D5]"><button type="button" onClick={() => setTipTarget(item)} className="flex-1 rounded-xl bg-[#D4AF37] text-black py-2.5 text-xs font-black inline-flex justify-center items-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" />{item.type === 'FOUND' ? "J’ai des éléments pour l’identifier" : "Transmettre une information"}</button><button type="button" onClick={() => void shareItem(item)} aria-label="Partager l’annonce" className="px-3 rounded-xl border border-white/15 light:border-[#E5E0D5]"><Share2 className="w-4 h-4" /></button><button type="button" onClick={() => { setReportTarget(item); setReportReason(''); }} aria-label="Signaler cette annonce" title="Signaler un problème" className="px-3 rounded-xl border border-white/15 light:border-[#E5E0D5] text-rose-500"><Flag className="w-4 h-4" /></button></div>
          </article>)}
        </div>}

        {tab === 'mine' && <div className="space-y-3">{myItems.length === 0 ? <div className="p-8 rounded-2xl border border-white/10 light:border-[#E5E0D5] text-center text-xs text-gray-400">Tu n’as pas encore publié d’annonce.</div> : myItems.map(item => <article key={item.id} className="p-4 rounded-2xl border border-white/10 light:border-[#E5E0D5] bg-white/5 light:bg-white space-y-2"><div className="flex justify-between gap-2"><div><span className="text-[10px] font-bold text-[#D4AF37]">{item.type === 'LOST' ? 'OBJET PERDU' : 'OBJET TROUVÉ'}</span><h3 className="text-sm font-black">{item.title}</h3></div><span className={'text-[10px] font-bold ' + (item.status === 'RETURNED' ? 'text-teal-500' : '')}>{item.status === 'OPEN' ? 'ACTIVE' : item.status === 'RETURNED' ? 'RESTITUÉE' : 'CLÔTURÉE'}</span></div><p className="text-xs">{item.city} — {item.district}</p>{item.photoUrls?.length ? <div className="grid grid-cols-3 gap-2">{item.photoUrls.slice(0, 3).map((url, index) => <img key={url + index} src={url} alt="Photo de l’objet" loading="lazy" className="w-full aspect-square object-cover rounded-lg" />)}</div> : null}{item.status === 'RETURNED' && <div className="p-2 rounded-lg bg-teal-500/10 text-teal-700 light:text-teal-800 text-xs"><Handshake className="mr-1 inline w-3.5 h-3.5" />Remis à {item.meetupPlace || 'lieu non précisé'}</div>}{item.reports?.length ? <div className="p-2 rounded-lg bg-rose-500/10 text-rose-700 text-xs">Un citoyen a signalé un problème sur cette annonce. Le Fondateur a été informé.</div> : null}{item.tips?.length ? <div className="space-y-2"><p className="text-[11px] font-bold">{item.type === 'FOUND' ? 'Demandes de vérification reçues' : 'Informations reçues'} ({item.tips.length})</p>{item.tips.map(t => <div key={t.id} className="p-2 rounded-lg bg-black/10 text-xs">{t.message}</div>)}</div> : null}{item.status === 'OPEN' && <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setReturnTarget(item); setReturnPlace(''); setReturnFeedback('OK'); }} className="px-3 py-2 rounded-xl border border-teal-500/40 text-teal-600 light:text-teal-800 text-xs font-bold inline-flex items-center gap-1"><Handshake className="w-3.5 h-3.5" />Objet restitué</button><button type="button" onClick={() => void closeAnnouncement(item)} className="px-3 py-2 rounded-xl border border-emerald-500/40 text-emerald-300 light:text-emerald-800 text-xs font-bold">Clôturer sans suite</button></div>}</article>)}</div>}

        <button type="button" onClick={() => { if (isGuest || !firebaseUser) { triggerAuthRequiredModal('Connecte-toi pour publier une annonce.'); return; } if (!assertEmailVerifiedForAction()) return; setCreateOpen(true); }} className="fixed right-4 bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] z-30 w-14 h-14 rounded-full bg-amber-500 text-black shadow-xl flex items-center justify-center border-2 border-amber-300/70" aria-label="Publier une annonce"><Plus className="w-6 h-6" /></button>
      </div>

      {createOpen && <div className="fixed inset-0 z-[9000] bg-black/75 flex items-center justify-center p-3"><form onSubmit={submitAnnouncement} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#141414] light:bg-white text-white light:text-[#171513] p-4 space-y-3 border border-[#D4AF37]/40">
        <div className="flex items-center justify-between"><h2 className="font-black text-sm">Publier une annonce</h2><button type="button" onClick={() => setCreateOpen(false)} aria-label="Fermer"><X className="w-5 h-5" /></button></div>
        <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-bold">Type<select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as LostFoundType }))} className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5]"><option value="LOST">J’ai perdu</option><option value="FOUND">J’ai trouvé</option></select></label><label className="text-[11px] font-bold">Catégorie<select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5]">{Object.entries(CATEGORY_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
        <label className="block text-[11px] font-bold">Titre<input required minLength={3} maxLength={80} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ex. Sac noir oublié dans un gbaka" className="mt-1 w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label>
        <label className="block text-[11px] font-bold">Description<textarea required minLength={15} maxLength={700} rows={3} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Décris l’objet et les circonstances sans révéler de code, adresse ou donnée privée." className="mt-1 w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label>
        {form.type === 'FOUND' && <div className="space-y-2">
          <div className="flex items-center justify-between gap-2"><label className="text-[11px] font-bold">Photos de l’objet (facultatif, 3 maximum)</label><span className="text-[10px] text-gray-400">{photoUrls.length}/3</span></div>
          <label className="flex items-center justify-center gap-2 w-full min-h-[44px] rounded-xl border border-dashed border-[#D4AF37]/60 bg-white/5 light:bg-[#FAF7F0] text-xs font-bold cursor-pointer">
            <ImagePlus className="w-4 h-4 text-[#D4AF37]" />{uploadingPhotos ? 'Envoi des photos…' : 'Ajouter des photos'}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingPhotos || photoUrls.length >= 3} onChange={handleFoundPhotos} className="sr-only" />
          </label>
          {photoUrls.length > 0 && <div className="grid grid-cols-3 gap-2">{photoUrls.map((url, index) => <div key={url} className="relative"><img src={url} alt={`Photo ajoutée ${index + 1}`} className="w-full aspect-square object-cover rounded-lg" /><button type="button" onClick={() => setPhotoUrls(current => current.filter((_, i) => i !== index))} aria-label="Retirer cette photo" className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/80 text-white flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button></div>)}</div>}
          <p className="text-[10px] text-amber-300 light:text-amber-800">Évite de montrer les numéros de série, codes, documents personnels ou détails secrets qui serviront à vérifier le propriétaire.</p>
        </div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><label className="text-[11px] font-bold">Date de perte / découverte (facultatif)<input type="date" max={new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Abidjan' }).format(new Date())} value={form.eventDate || ''} onChange={e => setForm(f => ({ ...f, eventDate: e.target.value }))} className="mt-1 w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label><label className="text-[11px] font-bold">Repère public (facultatif)<input maxLength={100} value={form.placeHint || ''} onChange={e => setForm(f => ({ ...f, placeHint: e.target.value }))} placeholder="Ex. près du marché" className="mt-1 w-full p-2.5 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label></div>
        <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-bold">Commune / ville<select required value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value, district: '' }))} className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs"><option value="">Choisir</option>{CITY_PRESETS.map(city => <option key={city.id} value={city.name}>{city.name}</option>)}</select></label><label className="text-[11px] font-bold">Quartier<input required minLength={2} maxLength={80} value={form.district} onChange={e => setForm(f => ({ ...f, district: e.target.value }))} placeholder="Quartier uniquement" className="mt-1 w-full p-2 rounded-xl bg-black/20 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs" /></label></div>
        <p className="text-[10px] text-amber-300 light:text-amber-800">Les coordonnées personnelles ne seront jamais affichées. Les réponses arrivent dans tes annonces.</p>
        <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-black text-xs disabled:opacity-50">{busy ? 'Publication…' : 'Publier'}</button>
      </form></div>}

      {tipTarget && <div className="fixed inset-0 z-[9001] bg-black/75 flex items-center justify-center p-3"><form onSubmit={sendTip} className="w-full max-w-md rounded-2xl bg-[#141414] p-4 text-white space-y-3 border border-white/15"><div className="flex justify-between items-center"><h2 className="text-sm font-black">{tipTarget.type === 'FOUND' ? "Vérifier la propriété de l’objet" : "Transmettre une information"} · {tipTarget.title}</h2><button type="button" onClick={() => setTipTarget(null)} aria-label="Fermer"><X className="w-5 h-5" /></button></div><p className="text-[11px] text-gray-400">{tipTarget.type === 'FOUND' ? "La réponse sera transmise en privé au déclarant. Décris des caractéristiques précises que seul le véritable propriétaire peut connaître. Ne transmets aucun code, document personnel ou argent." : "Ton message sera transmis en privé au déclarant. N’envoie pas de code, de pièce d’identité ou d’argent."}</p><textarea required minLength={10} maxLength={500} rows={4} value={tipMessage} onChange={e => setTipMessage(e.target.value)} placeholder={tipTarget.type === 'FOUND' ? "Décris les détails permettant de vérifier que l’objet t’appartient…" : "Explique ce que tu sais…"} className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs" /><button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-black text-xs">{busy ? 'Envoi…' : 'Envoyer en privé'}</button></form></div>}

      {returnTarget && <div className="fixed inset-0 z-[9001] bg-black/75 flex items-center justify-center p-3"><form onSubmit={submitReturn} className="w-full max-w-md rounded-2xl bg-[#141414] p-4 text-white space-y-3 border border-white/15">
        <div className="flex justify-between items-center"><h2 className="text-sm font-black inline-flex items-center gap-1.5"><Handshake className="w-4 h-4 text-teal-400" />Objet restitué · {returnTarget.title}</h2><button type="button" onClick={() => setReturnTarget(null)} aria-label="Fermer"><X className="w-5 h-5" /></button></div>
        <p className="text-[11px] text-gray-400">Remets toujours l’objet dans un lieu public, jamais à domicile : devant une pharmacie, une église, une mosquée, un commissariat… Ne demande ni code, ni pièce d’identité, ni argent.</p>
        <label className="block text-[10px] text-gray-400">Lieu public où l’objet a été remis</label>
        <input required minLength={3} maxLength={100} value={returnPlace} onChange={e => setReturnPlace(e.target.value)} placeholder="Ex. devant la pharmacie du Plateau…" className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs" />
        <label className="block text-[10px] text-gray-400">Comment ça s’est passé ?</label>
        <div className="flex gap-2">
          <button type="button" onClick={() => setReturnFeedback('OK')} className={'flex-1 py-2.5 rounded-xl text-xs font-black border ' + (returnFeedback === 'OK' ? 'bg-teal-500 text-black border-teal-500' : 'border-white/15 text-gray-300')}>Tout s’est bien passé</button>
          <button type="button" onClick={() => setReturnFeedback('PROBLEM')} className={'flex-1 py-2.5 rounded-xl text-xs font-black border ' + (returnFeedback === 'PROBLEM' ? 'bg-rose-500 text-black border-rose-500' : 'border-white/15 text-gray-300')}>Il y a eu un souci</button>
        </div>
        <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-black text-xs disabled:opacity-50">{busy ? 'Enregistrement…' : 'Confirmer la restitution'}</button>
      </form></div>}

      {reportTarget && <div className="fixed inset-0 z-[9001] bg-black/75 flex items-center justify-center p-3"><form onSubmit={submitReport} className="w-full max-w-md rounded-2xl bg-[#141414] p-4 text-white space-y-3 border border-white/15">
        <div className="flex justify-between items-center"><h2 className="text-sm font-black inline-flex items-center gap-1.5"><Flag className="w-4 h-4 text-rose-400" />Signaler · {reportTarget.title}</h2><button type="button" onClick={() => setReportTarget(null)} aria-label="Fermer"><X className="w-5 h-5" /></button></div>
        <p className="text-[11px] text-gray-400">Ton signalement est transmis en privé au Fondateur (annonce suspecte, litige, objet non restitué, demande d’argent…).</p>
        <textarea required minLength={5} maxLength={400} rows={4} value={reportReason} onChange={e => setReportReason(e.target.value)} placeholder="Explique le problème…" className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs" />
        <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-rose-500 text-black font-black text-xs disabled:opacity-50">{busy ? 'Envoi…' : 'Envoyer au Fondateur'}</button>
      </form></div>}
    </div>
  );
};
