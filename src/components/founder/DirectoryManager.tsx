import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import { CITY_PRESETS } from '../../data/locations';
import { DIRECTORY_CATEGORIES, DirectoryEntry, categoryOf, isOnDutyNow, parseBulkLines, dutyReminder, ABIDJAN_COMMUNES, COMMUNE_CENTERS } from '../../shared/directory';
import { createPortal } from 'react-dom';
import PharmacyPlacePin from './PharmacyPlacePin';
import { OVERPASS_ENDPOINTS, OVERPASS_QUERY, parseOverpass } from '../../shared/osmPharmacies';
import { InfoBubble } from '../ui/InfoBubble';

const EMPTY = {
  id: '', cityId: 'abidjan', category: 'pharmacie', name: '', description: '', phone: '', address: '', hours: '',
  open24h: false, onDuty: false, dutyUntil: '', active: true, order: 0, lat: '', lng: '',
};
type Form = typeof EMPTY;

const inputCls = 'w-full rounded-lg border border-white/15 bg-transparent px-2.5 py-2 text-xs';

/** Fondateur : ajouter, modifier, désactiver ou supprimer les lieux et services de la page « Explorer la Métropole ». */
export default function DirectoryManager() {
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [filterCity, setFilterCity] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState({ cityId: 'abidjan', category: 'pharmacie', text: '', onDuty: true, dutyUntil: '', replaceDuty: true });
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const bulkRows = useMemo(() => parseBulkLines(bulk.text), [bulk.text]);
  const reminder = useMemo(() => dutyReminder(entries), [entries]);
  const [autoStatus, setAutoStatus] = useState<{ lastSuccessAt?: string; lastSource?: string; lastRowsFound?: number; lastFailureAt?: string; lastError?: string } | null>(null);

  const loadAutoStatus = async () => {
    const d = await ServiceRequestService.authedCall('/api/admin/directory/pharmacy-auto-status');
    if (d?.success) setAutoStatus(d.status || null);
  };
  useEffect(() => { void loadAutoStatus(); }, []);

  const mountedRef = useRef(true);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => { mountedRef.current = false; timersRef.current.forEach(clearTimeout); }, []);
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoRunMsg, setAutoRunMsg] = useState<string | null>(null);
  const runAutoNow = async () => {
    if (!window.confirm("Récupérer maintenant la liste de garde sur les deux sites publics ? Elle remplacera la liste de garde automatique actuelle si elle est trouvée.")) return;
    setAutoRunning(true); setAutoRunMsg(null);
    const d = await ServiceRequestService.authedCall('/api/admin/directory/pharmacy-auto-run', { method: 'POST', body: {} });
    setAutoRunning(false);
    if (d?.success) {
      const skipped: string[] = Array.isArray(d.skipped) ? d.skipped : [];
      const srcErr: string[] = Array.isArray(d.sourceErrors) ? d.sourceErrors : [];
      setAutoRunMsg(
        `✅ ${d.rowsFound ?? '?'} pharmacies de garde trouvées (${d.source || '?'}${d.bothSources ? `, ${d.bothSources} confirmées par les deux sites` : ''}) : ${d.updated ?? 0} mise(s) à jour, ${d.created ?? 0} ajoutée(s)${d.cleared ? `, ${d.cleared} retirée(s) de la garde` : ''}.`
        + (srcErr.length ? ` ⚠️ ${srcErr.join(' ')}` : '')
        + (skipped.length ? ` ${skipped.length} à vérifier à la main : ${skipped.slice(0, 6).join(', ')}${skipped.length > 6 ? '…' : ''}.` : '')
      );
    }
    else setAutoRunMsg(`⚠️ Pas de mise à jour : ${d?.error || 'échec'}. La liste actuelle n'a pas été touchée.`);
    await loadAutoStatus();
    await load();
    // La recherche des positions continue en arrière-plan : on recharge la liste un peu plus tard.
    [25000, 70000, 130000].forEach((ms) => { const t = setTimeout(() => { if (mountedRef.current) void load(); }, ms); timersRef.current.push(t); });
  };

  // Import de TOUTES les pharmacies d'Abidjan (OpenStreetMap) : liste complète, séparée des pharmacies de garde.
  // Le formulaire s'ouvre en fenêtre au milieu de l'écran (plus de formulaire permanent en haut).
  const [formOpen, setFormOpen] = useState(false);
  // Liste officielle (UNPPCI) + pose des positions à la main
  const [rosterBusy, setRosterBusy] = useState(false);
  const [rosterMsg, setRosterMsg] = useState<string | null>(null);
  const runRosterImport = async () => {
    setRosterBusy(true); setRosterMsg(null);
    try {
      const d = await ServiceRequestService.authedCall('/api/admin/directory/pharmacy-roster-import', { method: 'POST', body: {} });
      if (d?.success) { setRosterMsg(`✅ ${d.total} pharmacies lues : ${d.created} ajoutées, ${d.updated} complétées, ${d.unchanged} déjà à jour.`); await load(); }
      else setRosterMsg(d?.error || 'Échec de l\'import.');
    } catch { setRosterMsg('Échec de l\'import, réessaie.'); }
    setRosterBusy(false);
  };
  const [placeCommune, setPlaceCommune] = useState<string>('port_bouet');
  const [placing, setPlacing] = useState<DirectoryEntry | null>(null);
  const [placeMsg, setPlaceMsg] = useState<string | null>(null);
  const savePosition = async (lat: number, lng: number) => {
    if (!placing) return;
    const d = await ServiceRequestService.authedCall(`/api/admin/directory/${placing.id}/position`, { method: 'POST', body: { lat, lng } });
    if (d?.success) { setPlaceMsg(`✅ ${placing.name} placée.`); setPlacing(null); await load(); }
    else throw new Error(d?.error || 'Échec, réessaie.');
  };
  const [osmBusy, setOsmBusy] = useState(false);
  const [osmMsg, setOsmMsg] = useState<string | null>(null);
  const runOsmImport = async () => {
    if (!window.confirm("Importer toutes les pharmacies d'Abidjan depuis OpenStreetMap ? Ça ajoute les fiches manquantes sans toucher à la garde ni à tes fiches existantes. Cela peut prendre jusqu'à une minute.")) return;
    setOsmBusy(true); setOsmMsg(null);
    try {
      // 1) On lit la liste depuis ce téléphone (les serveurs gratuits d'OpenStreetMap refusent souvent notre hébergeur).
      let body: any = {};
      const errs: string[] = [];
      for (const url of OVERPASS_ENDPOINTS) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 35000);
          let json: any;
          try {
            const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(OVERPASS_QUERY), signal: ctrl.signal });
            if (!r.ok) { errs.push(`${new URL(url).host} : HTTP ${r.status}`); continue; }
            json = await r.json();
          } finally { clearTimeout(timer); }
          const parsed = parseOverpass(json);
          parsed.items = parsed.items.slice(0, 900);
          if (parsed.items.length) { body = { items: parsed.items, skippedNoName: parsed.skippedNoName }; break; }
          errs.push(`${new URL(url).host} : liste vide`);
        } catch { errs.push(`${new URL(url).host} : injoignable`); }
      }
      // 2) Sinon, dernier recours : le serveur essaie lui-même.
      const d = await ServiceRequestService.authedCall('/api/admin/directory/pharmacy-osm-import', { method: 'POST', body });
      if (d && !d.success && !body.items && errs.length) d.error = `${d.error || ''} (Téléphone : ${errs.join(' ; ')})`;
      if (d?.success) setOsmMsg(`✅ ${d.found} pharmacies trouvées : ${d.created} ajoutée(s), ${d.updated} complétée(s), ${d.unchanged} déjà à jour${d.skippedNoName ? `, ${d.skippedNoName} ignorée(s) car sans nom` : ''}.`);
      else setOsmMsg(`⚠️ ${d?.error || "Échec de l'import."} Rien n'a été modifié.`);
      await load();
    } catch { setOsmMsg("⚠️ Échec (réseau). Rien n'a été modifié."); }
    finally { setOsmBusy(false); }
  };

  const runBulk = async () => {
    setBusy(true); setBulkMsg(null);
    const d = await ServiceRequestService.authedCall('/api/admin/directory/bulk', { method: 'POST', body: { ...bulk, rows: bulkRows } });
    setBusy(false);
    if (d?.success) { setBulkMsg(`✅ ${d.created} ajoutée(s), ${d.updated} mise(s) à jour${d.cleared ? `, ${d.cleared} retirée(s) de la garde` : ''}.`); setBulk(b => ({ ...b, text: '' })); await load(); }
    else setBulkMsg(d?.error || 'Échec.');
  };

  const load = async () => {
    const d = await ServiceRequestService.authedCall('/api/admin/directory');
    if (d?.success) setEntries(d.entries || []);
  };
  useEffect(() => { void load(); }, []);

  const save = async () => {
    setBusy(true); setMsg(null);
    const latNum = form.lat !== '' && !Number.isNaN(Number(form.lat)) ? Number(form.lat) : undefined;
    const lngNum = form.lng !== '' && !Number.isNaN(Number(form.lng)) ? Number(form.lng) : undefined;
    const entry = { ...form, lat: latNum, lng: lngNum };
    const d = await ServiceRequestService.authedCall('/api/admin/directory', { method: 'POST', body: { entry } });
    setBusy(false);
    if (d?.success) { setMsg(form.id ? 'Fiche modifiée.' : 'Fiche ajoutée.'); setFormOpen(false); setForm({ ...EMPTY, cityId: form.cityId }); await load(); }
    else setMsg(d?.error || 'Échec.');
  };

  // Photo de la fiche : réduite dans l'appli (large de 640 px max, JPEG) avant l'envoi.
  const [photoBusy, setPhotoBusy] = useState(false);
  const shrinkImage = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 640 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const ctx = c.getContext('2d');
      if (!ctx) { reject(new Error('canvas')); return; }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
  const uploadPhoto = async (file: File | undefined) => {
    if (!file || !form.id) return;
    setPhotoBusy(true); setMsg(null);
    try {
      let dataUrl: string;
      try { dataUrl = await shrinkImage(file); } catch { setMsg("Cette image n'a pas pu être lue."); return; }
      const d = await ServiceRequestService.authedCall(`/api/admin/directory/${form.id}/photo`, { method: 'PUT', body: { dataUrl } });
      setMsg(d?.success ? 'Photo enregistrée.' : (d?.error || 'Échec de la photo.'));
      await load();
    } catch { setMsg('Échec de l\'envoi (réseau). Réessaie.'); }
    finally { setPhotoBusy(false); }
  };
  const removePhoto = async () => {
    if (!form.id) return;
    setPhotoBusy(true);
    try {
      const d = await ServiceRequestService.authedCall(`/api/admin/directory/${form.id}/photo`, { method: 'DELETE' });
      setMsg(d?.success ? 'Photo retirée.' : (d?.error || 'Échec.'));
      await load();
    } catch { setMsg('Échec (réseau). Réessaie.'); }
    finally { setPhotoBusy(false); }
  };
  const currentPhotoV = entries.find(x => x.id === form.id)?.photoV;

  // Photos proposées par les utilisateurs : en attente de validation.
  const [pendingPhotos, setPendingPhotos] = useState<Array<{ id: string; entryId: string; entryName: string; dataUrl: string }>>([]);
  const [pendingBusy, setPendingBusy] = useState(false);
  const loadPending = async () => {
    try {
      const d = await ServiceRequestService.authedCall('/api/admin/directory/photo-submissions');
      if (d?.success && mountedRef.current) setPendingPhotos(d.items || []);
    } catch { /* réseau : on garde la liste actuelle */ }
  };
  useEffect(() => { void loadPending(); }, []);
  const decidePhoto = async (id: string, action: 'approve' | 'reject') => {
    setPendingBusy(true);
    try {
      const d = await ServiceRequestService.authedCall(`/api/admin/directory/photo-submissions/${id}/${action}`, { method: 'POST', body: {} });
      setMsg(d?.success ? (action === 'approve' ? 'Photo validée : elle est visible.' : 'Photo refusée.') : (d?.error || 'Échec.'));
      await loadPending();
      await load();
    } catch { setMsg('Échec (réseau). Réessaie.'); }
    finally { setPendingBusy(false); }
  };
  const removeGalleryPhoto = async (entryId: string, photoId: string) => {
    if (!window.confirm('Retirer cette photo ?')) return;
    try {
      const d = await ServiceRequestService.authedCall(`/api/admin/directory/${entryId}/gallery/${photoId}`, { method: 'DELETE' });
      setMsg(d?.success ? 'Photo retirée.' : (d?.error || 'Échec.'));
      await load();
    } catch { setMsg('Échec (réseau). Réessaie.'); }
  };
  const currentGallery: string[] = ((entries.find(x => x.id === form.id) as any)?.gallery as string[] | undefined) || [];

  const toggle = async (e: DirectoryEntry) => {
    await ServiceRequestService.authedCall('/api/admin/directory', { method: 'POST', body: { entry: { ...e, active: !e.active } } });
    await load();
  };

  const remove = async (e: DirectoryEntry) => {
    if (!window.confirm(`Supprimer « ${e.name} » ?`)) return;
    await ServiceRequestService.authedCall(`/api/admin/directory/${e.id}`, { method: 'DELETE' });
    await load();
  };

  const shown = useMemo(() => entries.filter(e => !filterCity || e.cityId === filterCity), [entries, filterCity]);
  const cityName = (id: string) => CITY_PRESETS.find(c => c.id === id)?.name || id;
  const set = (k: keyof Form, v: any) => setForm(f => ({ ...f, [k]: v }));

  const toPlace = useMemo(() => entries.filter((e) => e.category === 'pharmacie' && e.active !== false && !(typeof e.lat === 'number' && typeof e.lng === 'number') && ((e as any).commune || e.cityId) === placeCommune), [entries, placeCommune]);
  const toPlaceTotal = useMemo(() => entries.filter((e) => e.category === 'pharmacie' && e.active !== false && !(typeof e.lat === 'number' && typeof e.lng === 'number') && (e.cityId === 'abidjan' || ABIDJAN_COMMUNES.some((c) => c.id === ((e as any).commune || e.cityId)))).length, [entries]);
  const noPositionDuty = useMemo(() => entries.filter((e) => e.category === 'pharmacie' && isOnDutyNow(e) && !(typeof e.lat === 'number' && typeof e.lng === 'number')), [entries]);

  const autoStatusText = (() => {
    if (autoStatus?.lastSuccessAt) {
      const d = new Date(autoStatus.lastSuccessAt);
      const sameDay = d.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
      if (sameDay) return { ok: true, text: `✅ Récupération automatique réussie aujourd'hui (${autoStatus.lastRowsFound ?? '?'} pharmacies, source : ${autoStatus.lastSource || '?'}).` };
    }
    if (autoStatus?.lastFailureAt) {
      const d = new Date(autoStatus.lastFailureAt);
      const sameDay = d.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
      if (sameDay) return { ok: false, text: `⚠️ La récupération automatique a échoué aujourd'hui. ${autoStatus.lastError ? `(${autoStatus.lastError})` : ''} Utilise la saisie rapide ci-dessous.` };
    }
    return { ok: false, text: "ℹ️ Aucune récupération automatique n'a encore eu lieu aujourd'hui (elle passe chaque nuit vers 4h30)." };
  })();

  return (
    <div data-testid="directory-manager" className="space-y-4 text-xs">
      {noPositionDuty.length > 0 && (
        <div data-testid="pharmacy-no-position" className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3">
          <p className="font-bold">📍 {noPositionDuty.length} pharmacie(s) de garde sans position sur la carte</p>
          <p className="opacity-80 mt-1">{noPositionDuty.slice(0, 12).map((e) => e.name).join(' · ')}{noPositionDuty.length > 12 ? ' …' : ''}</p>
          <p className="opacity-80 mt-1">Elles restent visibles dans la liste pour les citoyens. Pour les placer sur la carte : « Modifier » la fiche puis saisis la latitude et la longitude.</p>
        </div>
      )}
      {autoStatusText && (
        <div data-testid="pharmacy-auto-status" className={`rounded-2xl border p-3 flex items-start justify-between gap-2 ${autoStatusText.ok ? 'border-emerald-400/40 bg-emerald-400/10' : 'border-amber-400/40 bg-amber-400/10'}`}>
          <span className="flex-1">
            {autoStatusText.text}
            <button type="button" onClick={runAutoNow} disabled={autoRunning} data-testid="pharmacy-auto-run" className="mt-2 block min-h-[40px] px-3 rounded-xl bg-[#D4AF37] text-black font-bold disabled:opacity-60 cursor-pointer">
              {autoRunning ? 'Récupération en cours…' : 'Récupérer maintenant'}
            </button>
            {autoRunMsg && <span className="mt-1.5 block font-semibold">{autoRunMsg}</span>}
          </span>
          <InfoBubble variant="pill" label="Notice" title="Mettre à jour les pharmacies de garde à la main" long testId="pharmacy-notice">
            <p>Cette notice sert si la récupération automatique n'a pas marché aujourd'hui (bandeau orange ci-dessus), pour toi ou pour une personne de confiance à qui tu délègues la mise à jour.</p>
            <p><strong>1. Où trouver la liste du jour</strong></p>
            <ul className="list-disc pl-5 space-y-1">
              <li>annuaireci.com/pharmacies-de-garde/abidjan/</li>
              <li>business.abidjan.net/pharmacies-de-garde</li>
              <li>Ou la liste de l'Ordre National des Pharmaciens de Côte d'Ivoire si tu l'as.</li>
            </ul>
            <p><strong>2. Comment la saisir ici, en un seul coup</strong></p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Ouvre le panneau « 📋 Ajouter plusieurs fiches d'un coup » juste en dessous.</li>
              <li>Choisis Ville = Abidjan (ou la commune), Catégorie = Pharmacie.</li>
              <li>Colle une pharmacie par ligne : <em>Nom ; téléphone ; adresse</em> — par exemple « Pharmacie Belle Cité ; 05 44 29 29 69 ; Abobo, quartier BC ».</li>
              <li>Coche « De garde cette semaine », choisis la date de fin, coche « Retirer la garde des autres de cette liste ».</li>
              <li>Clique sur « Enregistrer ». C'est immédiatement visible pour les citoyens.</li>
            </ul>
            <p><strong>3. Ce qui se passe automatiquement</strong></p>
            <p>Chaque nuit vers 4h30, l'application réessaie toute seule. Si ça échoue encore, tu reçois une notification, et un deuxième contrôle a lieu à 7h et 18h tant qu'aucune liste n'est visible aux citoyens.</p>
          </InfoBubble>
        </div>
      )}
      <div data-testid="pharmacy-osm-card" className="rounded-2xl border border-white/15 p-3 space-y-2">
        <p className="font-bold">💊 Toutes les pharmacies d'Abidjan</p>
        <p className="opacity-80 leading-snug">Importe la liste complète depuis OpenStreetMap (gratuit), avec leur position sur la carte. Elle reste séparée des pharmacies de garde. Les pharmacies sans nom sont ignorées. À refaire de temps en temps pour la mettre à jour.</p>
        <button type="button" onClick={runOsmImport} disabled={osmBusy} data-testid="pharmacy-osm-import" className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] text-black font-bold disabled:opacity-60 cursor-pointer">
          {osmBusy ? 'Import en cours…' : 'Importer toutes les pharmacies'}
        </button>
        {osmMsg && <p className="font-semibold">{osmMsg}</p>}
      </div>
      <div data-testid="pharmacy-roster-card" className="rounded-2xl border border-white/15 p-3 space-y-2">
        <p className="font-bold">📋 Liste officielle des pharmacies (UNPPCI, janvier 2026)</p>
        <p className="opacity-80 leading-snug">Ajoute les 475 pharmacies d'Abidjan avec leur commune, leur téléphone et un repère d'adresse. Ce n'est PAS un tour de garde (la liste date de janvier). Elle complète les fiches déjà présentes sans rien écraser. Les nouvelles fiches n'ont pas de position : place-les ensuite sur la carte ci-dessous.</p>
        <button type="button" onClick={runRosterImport} disabled={rosterBusy} data-testid="pharmacy-roster-import" className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] text-black font-bold disabled:opacity-60 cursor-pointer">
          {rosterBusy ? 'Import en cours…' : 'Importer la liste officielle'}
        </button>
        {rosterMsg && <p className="font-semibold">{rosterMsg}</p>}
      </div>
      <div data-testid="pharmacy-place-card" className="rounded-2xl border border-white/15 p-3 space-y-2">
        <p className="font-bold">📍 Pharmacies à placer sur la carte ({toPlaceTotal})</p>
        <p className="opacity-80 leading-snug">Choisis une commune, touche « Placer », puis touche la carte à l'endroit exact. C'est la méthode la plus précise.</p>
        <div className="flex flex-wrap gap-1.5">
          {ABIDJAN_COMMUNES.map((c) => (
            <button key={c.id} type="button" onClick={() => setPlaceCommune(c.id)} className={`px-2.5 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer ${placeCommune === c.id ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-white/20'}`}>{c.name}</button>
          ))}
        </div>
        {placeMsg && <p className="font-semibold">{placeMsg}</p>}
        {toPlace.length > 80 && <p className="opacity-70">80 premières sur {toPlace.length} (les autres apparaissent au fur et à mesure).</p>}
        {toPlace.length === 0 ? <p className="opacity-70">Aucune pharmacie à placer dans cette commune.</p> : (
          <ul className="space-y-1.5 max-h-72 overflow-y-auto">
            {toPlace.slice(0, 80).map((e) => (
              <li key={e.id} className="flex items-center gap-2 rounded-xl border border-white/10 p-2">
                <div className="min-w-0 flex-1"><p className="font-bold truncate">{e.name}</p><p className="opacity-70 truncate text-[10.5px]">{e.address || e.phone}</p></div>
                <button type="button" onClick={() => { setPlaceMsg(null); setPlacing(e); }} className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-black font-bold cursor-pointer">Placer</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {placing && <PharmacyPlacePin name={placing.name} hint={placing.address} center={COMMUNE_CENTERS[placeCommune] || [5.33, -4.02]} onCancel={() => setPlacing(null)} onSave={savePosition} />}
      {reminder && (
        <div data-testid="duty-reminder" className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 flex items-start gap-2">
          <span>⏰</span>
          <div className="flex-1"><p className="font-bold">Rappel Fondateur</p><p className="opacity-90 leading-snug">{reminder}</p></div>
          <button type="button" onClick={() => setBulkOpen(true)} className="px-2 py-1 rounded-lg bg-amber-400 text-black font-bold">Mettre à jour</button>
        </div>
      )}

      {pendingPhotos.length > 0 && (
        <div data-testid="pending-photos" className="rounded-2xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 p-3 space-y-2.5">
          <p className="font-bold">📷 Photos à valider ({pendingPhotos.length})</p>
          {pendingPhotos.map(p => (
            <div key={p.id} className="rounded-xl border border-white/15 p-2 space-y-2">
              <p className="font-bold truncate">{p.entryName || 'Pharmacie'}</p>
              <img src={p.dataUrl} alt="Photo proposée" className="w-full max-h-56 object-cover rounded-lg" />
              <div className="flex gap-2">
                <button type="button" disabled={pendingBusy} onClick={() => void decidePhoto(p.id, 'approve')} className="flex-1 py-2 rounded-lg bg-emerald-500 text-black font-bold">Valider</button>
                <button type="button" disabled={pendingBusy} onClick={() => void decidePhoto(p.id, 'reject')} className="flex-1 py-2 rounded-lg border border-white/25 font-bold">Refuser</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-white/15 p-4 space-y-3">
        <button type="button" data-testid="bulk-toggle" onClick={() => setBulkOpen(o => !o)} className="w-full flex items-center justify-between font-extrabold text-sm">
          <span>📋 Ajouter plusieurs fiches d'un coup</span><span>{bulkOpen ? '−' : '+'}</span>
        </button>
        {bulkOpen && (
          <div data-testid="bulk-panel" className="space-y-2">
            <p className="opacity-80 leading-snug">Colle une ligne par fiche : <b>Nom ; téléphone ; adresse</b>. Si la fiche existe déjà (même nom), elle est mise à jour au lieu d'être doublée.</p>
            <div className="grid grid-cols-2 gap-2">
              <select className={inputCls} value={bulk.cityId} onChange={e => setBulk(b => ({ ...b, cityId: e.target.value }))}>
                {CITY_PRESETS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className={inputCls} value={bulk.category} onChange={e => setBulk(b => ({ ...b, category: e.target.value }))}>
                {DIRECTORY_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
              </select>
            </div>
            <textarea data-testid="bulk-text" rows={6} className={inputCls} value={bulk.text} onChange={e => setBulk(b => ({ ...b, text: e.target.value }))} placeholder={'Pharmacie de la Riviera ; +225 27 22 00 00 00 ; Riviera 2\nPharmacie Saint-Jean ; 0707070707 ; Cocody'} />
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={bulk.onDuty} onChange={e => setBulk(b => ({ ...b, onDuty: e.target.checked }))} />De garde cette semaine</label>
              {bulk.onDuty && <label className="flex items-center gap-1.5">jusqu'au <input data-testid="bulk-until" type="date" className={`${inputCls} w-auto`} value={bulk.dutyUntil} onChange={e => setBulk(b => ({ ...b, dutyUntil: e.target.value }))} /></label>}
              {bulk.onDuty && <label className="flex items-center gap-1.5"><input type="checkbox" checked={bulk.replaceDuty} onChange={e => setBulk(b => ({ ...b, replaceDuty: e.target.checked }))} />Retirer la garde des autres de cette liste</label>}
            </div>
            <button type="button" data-testid="bulk-save" disabled={busy || bulkRows.length === 0 || (bulk.onDuty && !bulk.dutyUntil)} onClick={runBulk} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold disabled:opacity-50">
              Enregistrer {bulkRows.length} fiche(s)
            </button>
            {bulk.onDuty && !bulk.dutyUntil && <p className="text-amber-400">Choisis la date de fin de garde.</p>}
            {bulkMsg && <p className="text-center">{bulkMsg}</p>}
          </div>
        )}
      </div>

      <button type="button" data-testid="dir-add-open" onClick={() => { setForm({ ...EMPTY, cityId: form.cityId }); setMsg(''); setFormOpen(true); }} className="w-full min-h-[44px] rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 font-extrabold text-sm cursor-pointer">➕ Ajouter un lieu ou un service</button>
      {msg && !formOpen && <p className="text-center font-semibold">{msg}</p>}

      {formOpen && createPortal(
      <div className="fixed inset-0 z-[1100] bg-black/70 flex items-center justify-center p-3" role="dialog" aria-label="Fiche annuaire" onClick={(ev) => { if (ev.target === ev.currentTarget && !busy) { setFormOpen(false); setMsg(''); setForm({ ...EMPTY, cityId: form.cityId }); } }}>
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#D4AF37]/40 bg-[#171513] text-white p-4 space-y-3 shadow-2xl">
        <p className="font-extrabold text-sm">{form.id ? '✏️ Modifier la fiche' : '➕ Ajouter un lieu ou un service'}</p>
        <p className="opacity-80 leading-snug">Ce que tu saisis ici s'affiche sur la page « Explorer la Métropole » des citoyens. Rien n'est inventé : sans fiche, la page indique « Bientôt disponible ».</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">Ville / commune
            <select data-testid="dir-city" className={inputCls} value={form.cityId} onChange={e => set('cityId', e.target.value)}>
              {CITY_PRESETS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="space-y-1">Catégorie
            <select data-testid="dir-category" className={inputCls} value={form.category} onChange={e => set('category', e.target.value)}>
              {DIRECTORY_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
            </select>
          </label>
        </div>
        <label className="block space-y-1">Nom
          <input data-testid="dir-name" className={inputCls} value={form.name} maxLength={100} onChange={e => set('name', e.target.value)} placeholder="Ex : Pharmacie de la Riviera" />
        </label>
        <label className="block space-y-1">Description (facultatif)
          <input className={inputCls} value={form.description} maxLength={240} onChange={e => set('description', e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">Téléphone
            <input data-testid="dir-phone" className={inputCls} value={form.phone} inputMode="tel" onChange={e => set('phone', e.target.value)} placeholder="+225 …" />
          </label>
          <label className="space-y-1">Horaires
            <input className={inputCls} value={form.hours} maxLength={80} onChange={e => set('hours', e.target.value)} placeholder="8h – 20h" />
          </label>
        </div>
        <label className="block space-y-1">Adresse
          <input className={inputCls} value={form.address} maxLength={160} onChange={e => set('address', e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">Latitude (facultatif, pour la carte)
            <input data-testid="dir-lat" className={inputCls} value={form.lat} inputMode="decimal" onChange={e => set('lat', e.target.value)} placeholder="Ex : 5.3599" />
          </label>
          <label className="space-y-1">Longitude (facultatif, pour la carte)
            <input data-testid="dir-lng" className={inputCls} value={form.lng} inputMode="decimal" onChange={e => set('lng', e.target.value)} placeholder="Ex : -4.0083" />
          </label>
        </div>
        <p className="opacity-60 text-[10.5px] -mt-1">Sans ces 2 champs, la fiche n'apparaît pas sur la carte (seulement dans la liste « Explorer »). Pour les trouver : ouvre la carte, place-toi sur la pharmacie, et note les coordonnées affichées (ou utilise Google Maps : clic droit sur le lieu → les chiffres copiés sont lat, lng).</p>
        <div data-testid="dir-photo-block" className="rounded-xl border border-white/15 p-2.5 space-y-2">
          <p className="font-bold">Photo de la fiche (facultatif)</p>
          {!form.id ? (
            <p className="opacity-60 text-[10.5px]">Enregistre d'abord la fiche, puis touche « Modifier » pour ajouter une photo.</p>
          ) : (
            <>
              {currentPhotoV && <img src={`/api/directory/photo/${form.id}?v=${encodeURIComponent(currentPhotoV)}`} alt="Photo actuelle" className="w-full h-32 object-cover rounded-lg" />}
              <div className="flex flex-wrap gap-2">
                <label className="px-3 py-2 rounded-lg bg-[#D4AF37] text-black font-bold cursor-pointer">
                  {photoBusy ? 'Envoi…' : (currentPhotoV ? 'Changer la photo' : 'Ajouter une photo')}
                  <input data-testid="dir-photo-input" type="file" accept="image/*" className="hidden" disabled={photoBusy} onChange={e => { void uploadPhoto(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {currentPhotoV && <button type="button" disabled={photoBusy} onClick={() => void removePhoto()} className="px-3 py-2 rounded-lg border border-white/15">Retirer la photo</button>}
              </div>
              {currentGallery.length > 0 && (
                <div>
                  <p className="opacity-70 text-[10.5px] mb-1">Photos des utilisateurs (validées)</p>
                  <div className="flex flex-wrap gap-2">
                    {currentGallery.map(g => (
                      <div key={g} className="relative">
                        <img src={`/api/directory/gallery/${g}`} alt="Photo validée" className="w-20 h-20 object-cover rounded-lg" />
                        <button type="button" onClick={() => void removeGalleryPhoto(form.id, g)} aria-label="Retirer cette photo" className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-red-600 text-white text-xs font-black">✕</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.open24h} onChange={e => set('open24h', e.target.checked)} />Ouvert 24h/24</label>
          <label className="flex items-center gap-1.5"><input data-testid="dir-duty" type="checkbox" checked={form.onDuty} onChange={e => set('onDuty', e.target.checked)} />De garde</label>
          {form.onDuty && (
            <label className="flex items-center gap-1.5">jusqu'au
              <input type="date" className={`${inputCls} w-auto`} value={form.dutyUntil} onChange={e => set('dutyUntil', e.target.value)} />
            </label>
          )}
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.active} onChange={e => set('active', e.target.checked)} />Visible</label>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { setFormOpen(false); setMsg(''); setForm({ ...EMPTY, cityId: form.cityId }); }} className="flex-1 py-2.5 rounded-xl border border-white/15 font-bold cursor-pointer">Annuler</button>
          <button type="button" data-testid="dir-save" disabled={busy} onClick={save} className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold disabled:opacity-50">{form.id ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
        {msg && <p className="text-center">{msg}</p>}
      </div>
      </div>, document.body)}

      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold">Fiches ({shown.length})</p>
        <select className={`${inputCls} w-auto`} value={filterCity} onChange={e => setFilterCity(e.target.value)}>
          <option value="">Toutes les villes</option>
          {CITY_PRESETS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {shown.length === 0 && <p className="opacity-70 text-center py-6">Aucune fiche pour l'instant.</p>}
      <div className="space-y-2">
        {shown.map(e => (
          <div key={e.id} className={`rounded-xl border border-white/10 p-3 flex items-center gap-3 ${e.active ? '' : 'opacity-50'}`}>
            <span className="text-xl">{categoryOf(e.category)?.icon || '📍'}</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold truncate">{e.name}{isOnDutyNow(e) && <span className="ml-1 text-[10px] text-emerald-400">de garde</span>}{typeof e.lat === 'number' && typeof e.lng === 'number' && <span className="ml-1 text-[10px] text-[#D4AF37]">📍 carte</span>}</p>
              <p className="text-[10px] opacity-70 truncate">{cityName(e.cityId)} · {categoryOf(e.category)?.label} · {e.phone || 'sans numéro'}</p>
            </div>
            <button type="button" onClick={() => { setMsg(''); setForm({ ...EMPTY, ...e, lat: typeof e.lat === 'number' ? String(e.lat) : '', lng: typeof e.lng === 'number' ? String(e.lng) : '' } as Form); setFormOpen(true); }} className="px-2 py-1 rounded-lg border border-white/15">Modifier</button>
            <button type="button" onClick={() => toggle(e)} className="px-2 py-1 rounded-lg border border-white/15">{e.active ? 'Masquer' : 'Afficher'}</button>
            <button type="button" onClick={() => remove(e)} className="px-2 py-1 rounded-lg border border-red-500/40 text-red-400">Suppr.</button>
          </div>
        ))}
      </div>
    </div>
  );
}
