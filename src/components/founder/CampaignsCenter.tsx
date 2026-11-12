import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, Play, Pause, Square, Trash2 } from 'lucide-react';
import { CampaignService, CampaignRow, CampaignTier, CommunicationsService, CommunicationItem } from '../../services/communityService';

const card = 'rounded-2xl border border-[#D4AF37]/30 bg-white dark:bg-black/40 p-4 space-y-3';
const input = 'w-full rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-black/40 px-2.5 py-1.5 text-sm text-[#171513] dark:text-white';
const btn = 'px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer disabled:opacity-50';
const STATUS_LABEL: Record<string, string> = { DRAFT: 'Brouillon', LAUNCHED: 'Lancée', PAUSED: 'En pause', ENDED: 'Terminée' };

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Centre Fondateur : créer, lancer et suivre les campagnes de récompense automatiques + publier des annonces. */
export const CampaignsCenter: React.FC = () => {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [moduleActive, setModuleActive] = useState(true);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('Ambassadeurs AfriSOS');
  const [description, setDescription] = useState('Invite tes proches : plus ils sont actifs, plus tu gagnes de jetons.');
  const [startsAt, setStartsAt] = useState(() => toLocalInput(new Date(Date.now() + 7 * 86400000)));
  const [endsAt, setEndsAt] = useState(() => toLocalInput(new Date(Date.now() + 37 * 86400000)));
  const [tiers, setTiers] = useState<Array<{ target: string; tokens: string }>>([
    { target: '3', tokens: '5' }, { target: '10', tokens: '15' }, { target: '25', tokens: '40' }
  ]);
  const [tokenBudget, setTokenBudget] = useState('2000');
  const [preAnnounceDays, setPreAnnounceDays] = useState('7');

  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annCategory, setAnnCategory] = useState('news');
  const [annWhen, setAnnWhen] = useState('');
  const [announcements, setAnnouncements] = useState<CommunicationItem[]>([]);

  const load = useCallback(() => {
    CampaignService.founderList().then((r) => { setCampaigns(r.items); setModuleActive(r.moduleActive); }).catch((e) => setMsg(e.message));
    CommunicationsService.founderList().then((r) => setAnnouncements(r.items)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { await fn(); setMsg(ok); load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const create = () => run(() => CampaignService.founderCreate({
    name, description,
    startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(),
    tiers: tiers.map((t) => ({ target: Number(t.target), tokens: Number(t.tokens) })) as CampaignTier[],
    tokenBudget: Number(tokenBudget), preAnnounceDays: Number(preAnnounceDays)
  }), 'Campagne créée en brouillon. Clique sur « Lancer » quand tu es prêt.');

  const numField = (v: string, set: (s: string) => void, w = 'w-20') => (
    <input className={`${input} ${w}`} inputMode="numeric" value={v} onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />
  );

  return (
    <div className="space-y-4 max-w-3xl">
      <h2 className="text-lg font-black text-[#171513] dark:text-white flex items-center gap-2"><Megaphone className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" /> Campagnes & annonces</h2>
      {!moduleActive && (
        <p className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
          Le module « Campagnes de récompense (Fondateur) » est éteint : aucune campagne ne tourne et rien n'est versé. Active-le dans le Centre de Déploiement quand tu veux démarrer.
        </p>
      )}
      {msg && <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">{msg}</p>}

      <div className={card}>
        <p className="text-sm font-black text-[#171513] dark:text-white">Nouvelle campagne (objectif : filleuls actifs)</p>
        <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de la campagne" maxLength={80} />
        <textarea className={input} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Message d'annonce" maxLength={400} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#57524D] dark:text-slate-300">
          <label className="space-y-1 block">Début<input type="datetime-local" className={input} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></label>
          <label className="space-y-1 block">Fin<input type="datetime-local" className={input} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></label>
        </div>
        <div className="space-y-1.5 text-xs text-[#57524D] dark:text-slate-300">
          <p className="font-bold">Paliers : à N filleuls actifs, le parrain reçoit X jetons</p>
          {tiers.map((t, i) => (
            <div key={i} className="flex items-center gap-2">
              <span>Palier {i + 1} :</span>
              {numField(t.target, (v) => setTiers(tiers.map((x, j) => (j === i ? { ...x, target: v } : x))), 'w-16')}
              <span>filleuls →</span>
              {numField(t.tokens, (v) => setTiers(tiers.map((x, j) => (j === i ? { ...x, tokens: v } : x))), 'w-16')}
              <span>jetons</span>
              {tiers.length > 1 && <button type="button" className="text-red-500 cursor-pointer" onClick={() => setTiers(tiers.filter((_, j) => j !== i))} aria-label="Retirer le palier"><Trash2 className="w-3.5 h-3.5" /></button>}
            </div>
          ))}
          {tiers.length < 6 && <button type="button" className="text-[#8A6A12] dark:text-[#D4AF37] font-bold cursor-pointer" onClick={() => setTiers([...tiers, { target: '', tokens: '' }])}>+ Ajouter un palier</button>}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#57524D] dark:text-slate-300">
          <label className="flex items-center gap-1.5">Plafond total de jetons {numField(tokenBudget, setTokenBudget, 'w-24')}</label>
          <label className="flex items-center gap-1.5">Annonce avant le début (jours) {numField(preAnnounceDays, setPreAnnounceDays, 'w-14')}</label>
        </div>
        <button type="button" disabled={busy} onClick={create} className={`${btn} bg-[#D4AF37] text-black`}>Créer la campagne</button>
      </div>

      <div className={card}>
        <p className="text-sm font-black text-[#171513] dark:text-white">Mes campagnes</p>
        {campaigns.length === 0 && <p className="text-xs text-[#57524D] dark:text-slate-400">Aucune campagne pour le moment.</p>}
        {campaigns.map((c) => (
          <div key={c.id} className="rounded-xl border border-[#E5E0D5] dark:border-gray-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-black text-[#171513] dark:text-white truncate">{c.name}</p>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] shrink-0">{STATUS_LABEL[c.status] || c.status}</span>
            </div>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">
              Du {new Date(c.startsAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} au {new Date(c.endsAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · Jetons versés : {c.tokensGranted || 0} / {c.tokenBudget}
              {c.endedReason === 'BUDGET' ? ' (plafond atteint)' : ''}
            </p>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">Paliers : {c.tiers.map((t) => `${t.target} → ${t.tokens}`).join(' · ')}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {(c.status === 'DRAFT' || c.status === 'PAUSED') && <button type="button" disabled={busy} className={`${btn} bg-emerald-500 text-white flex items-center gap-1`} onClick={() => run(() => CampaignService.founderSetStatus(c.id, 'LAUNCHED'), 'Campagne lancée : tout est automatique.')}><Play className="w-3 h-3" />Lancer</button>}
              {c.status === 'LAUNCHED' && <button type="button" disabled={busy} className={`${btn} bg-amber-500 text-black flex items-center gap-1`} onClick={() => run(() => CampaignService.founderSetStatus(c.id, 'PAUSED'), 'Campagne en pause.')}><Pause className="w-3 h-3" />Pause</button>}
              {(c.status === 'LAUNCHED' || c.status === 'PAUSED') && <button type="button" disabled={busy} className={`${btn} bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-200 flex items-center gap-1`} onClick={() => run(() => CampaignService.founderSetStatus(c.id, 'ENDED'), 'Campagne terminée.')}><Square className="w-3 h-3" />Terminer</button>}
              {c.status !== 'LAUNCHED' && <button type="button" disabled={busy} className={`${btn} bg-red-500/10 text-red-600 border border-red-500/30`} onClick={() => run(() => CampaignService.founderDelete(c.id), 'Campagne supprimée.')}>Supprimer</button>}
            </div>
          </div>
        ))}
      </div>

      <div className={card}>
        <p className="text-sm font-black text-[#171513] dark:text-white">Annonce dans « Communication & Alertes »</p>
        <input className={input} value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Titre" maxLength={120} />
        <textarea className={input} rows={3} value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} placeholder="Message" maxLength={1000} />
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          <span className="text-[#57524D] dark:text-slate-400 self-center">Modèles rapides :</span>
          {[
            ['Boutique de style', 'Nouveautés dans la Boutique de style', 'Découvre les nouveaux articles de la Boutique de style : couleurs, bannières, titres, voix de Raphaël et ambiances.'],
            ['Boutique d\'avatars', 'Nouveaux avatars disponibles', 'De nouveaux avatars, cadres et auras viennent d\'arriver dans la boutique. Va jeter un œil !'],
            ['Sacoches de jetons', 'Offre sur les jetons', 'Profite de nos offres sur les sacoches de jetons pour t\'offrir tes articles préférés.'],
            ['Édition limitée', 'Édition limitée : quantité réduite', 'Une édition limitée vient d\'arriver, en quantité réduite et pour une durée limitée. Ne tarde pas !']
          ].map(([label, t, m]) => (
            <button key={label} type="button" className="px-2 py-1 rounded-full border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] font-bold cursor-pointer" onClick={() => { setAnnTitle(t); setAnnMessage(m); setAnnCategory('news'); }}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#57524D] dark:text-slate-300">
          <select className={`${input} w-auto`} value={annCategory} onChange={(e) => setAnnCategory(e.target.value)}>
            <option value="news">Actualités AfriSOS</option>
            <option value="alert">Alerte importante</option>
            <option value="service">Service</option>
            <option value="safety">Conseil sécurité</option>
          </select>
          <label className="flex items-center gap-1.5">Programmer (facultatif)<input type="datetime-local" className={`${input} w-auto`} value={annWhen} onChange={(e) => setAnnWhen(e.target.value)} /></label>
        </div>
        <button type="button" disabled={busy || !annTitle.trim() || !annMessage.trim()} className={`${btn} bg-[#D4AF37] text-black`}
          onClick={() => run(async () => {
            await CommunicationsService.founderPublish(annTitle, annMessage, annCategory, annWhen ? new Date(annWhen).toISOString() : undefined);
            setAnnTitle(''); setAnnMessage(''); setAnnWhen('');
          }, annWhen ? 'Annonce programmée.' : 'Annonce publiée.')}>
          {annWhen ? 'Programmer' : 'Publier maintenant'}
        </button>
        <div className="space-y-1.5 pt-1">
          {announcements.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-2 text-[11px] text-[#57524D] dark:text-slate-400 border-t border-[#E5E0D5] dark:border-gray-800 pt-1.5">
              <span className="min-w-0"><b className="text-[#171513] dark:text-white">{a.title}</b> · {new Date(a.publishAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}{new Date(a.publishAt).getTime() > Date.now() ? ' (programmée)' : ''}</span>
              <button type="button" className="text-red-500 cursor-pointer shrink-0" onClick={() => run(() => CommunicationsService.founderDelete(a.id), 'Annonce supprimée.')} aria-label="Supprimer l'annonce"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default CampaignsCenter;
