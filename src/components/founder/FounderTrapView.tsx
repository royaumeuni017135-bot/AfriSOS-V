import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bell, Crown, Loader2, Search } from 'lucide-react';

/**
 * Faux Cockpit Fondateur (piège). Tout est inventé et reste dans l'écran : AUCUN appel au serveur, AUCUNE vraie donnée.
 * Il ressemble à un vrai tableau mais il est lent et capricieux (squelettes de chargement, erreurs réseau, délais dépassés,
 * code de confirmation toujours refusé) pour faire perdre du temps.
 */

type TabId = 'apercu' | 'users' | 'moderation' | 'alertes' | 'territoire' | 'finance' | 'support' | 'export';
const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'apercu', label: '🏛️ Vue d’ensemble' },
  { id: 'users', label: '👥 Utilisateurs' },
  { id: 'moderation', label: '🛡️ Modération' },
  { id: 'alertes', label: '🚨 Alertes' },
  { id: 'territoire', label: '🗺️ Territoire' },
  { id: 'finance', label: '💰 Finance' },
  { id: 'support', label: '💬 Support' },
  { id: 'export', label: '📤 Export' },
];

function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}
const R = seeded(20251121);
const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
const VILLES = ['Abidjan', 'Bouaké', 'Yamoussoukro', 'San-Pédro', 'Daloa', 'Korhogo', 'Man', 'Abengourou'];
const ZONES = ['Cocody', 'Yopougon', 'Plateau', 'Abobo', 'Marcory', 'Treichville', 'Koumassi', 'Port-Bouët', 'Adjamé', 'Attécoubé'];
const USERS = Array.from({ length: 64 }, (_, i) => {
  const a = Math.floor(R() * 900) + 100, b = Math.floor(R() * 900) + 100;
  const mail = ['gmail.com', 'yahoo.fr', 'outlook.com', 'icloud.com'][Math.floor(R() * 4)];
  return {
    id: `u${i}`, pseudo: `Veilleur-${a}-${b}`, ville: pick(VILLES), niveau: Math.floor(R() * 9) + 1,
    xp: Math.floor(R() * 5200) + 80, signalements: Math.floor(R() * 40), actif: R() > 0.12,
    mail: `${String.fromCharCode(97 + Math.floor(R() * 26))}***${Math.floor(R() * 90) + 10}@${mail}`,
    depuis: `${Math.floor(R() * 27) + 1}/${Math.floor(R() * 11) + 1}/2025`,
    vu: pick(['il y a 3 min', 'il y a 18 min', 'il y a 2 h', 'hier', 'il y a 4 jours']),
  };
});
const REPORTS = Array.from({ length: 12 }, (_, i) => ({
  id: `m${i}`, type: pick(['Accident de la route', 'Coupure de courant', 'Inondation', 'Arnaque par SMS', 'Embouteillage anormal', 'Rassemblement']),
  zone: pick(ZONES), auteur: `Veilleur-${Math.floor(R() * 900) + 100}-${Math.floor(R() * 900) + 100}`, conf: Math.floor(R() * 4), contest: Math.floor(R() * 3),
}));
const ALERTS = Array.from({ length: 14 }, (_, i) => ({
  id: `a${i}`, titre: pick(['Coupure de courant prolongée', 'Zone inondée', 'Accident majeur', 'Alerte arnaque Mobile Money', 'Manifestation signalée', 'Route barrée']),
  zone: pick(ZONES), niveau: pick(['Faible', 'Modéré', 'Élevé', 'Critique']), vues: Math.floor(R() * 4200) + 120,
}));
const TX = Array.from({ length: 24 }, (_, i) => ({
  id: `t${i}`, ref: `TX-${Math.floor(R() * 900000) + 100000}`, montant: (Math.floor(R() * 40) + 4) * 500, moyen: pick(['Orange Money', 'MTN MoMo', 'Wave', 'Moov Money']),
  quand: pick(['aujourd’hui 09:12', 'aujourd’hui 07:48', 'hier 21:30', 'hier 16:05', 'avant-hier 11:22']),
}));
const CONVS = Array.from({ length: 10 }, (_, i) => ({
  id: `c${i}`, pseudo: `Veilleur-${Math.floor(R() * 900) + 100}-${Math.floor(R() * 900) + 100}`,
  extrait: pick(['Bonjour, mon alerte n’apparaît pas sur la carte…', 'Je n’arrive pas à recharger mes jetons.', 'Comment changer mon quartier ?', 'Merci pour votre réponse rapide !']),
  quand: pick(['il y a 6 min', 'il y a 41 min', 'il y a 3 h', 'hier']),
}));
const wait = (min: number, max: number) => new Promise<void>((r) => setTimeout(r, min + Math.random() * (max - min)));
const fmt = (n: number) => n.toLocaleString('fr-FR');

const Skeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="flex flex-col gap-2 py-1">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-14 rounded-2xl bg-gradient-to-r from-white/[0.04] via-white/[0.09] to-white/[0.04] border border-white/5 animate-pulse" />
    ))}
  </div>
);
const Spin: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex items-center gap-2 text-xs text-gray-400 py-2"><Loader2 className="w-4 h-4 animate-spin" /> {text}</div>
);

const Spark: React.FC<{ seed: number; color?: string }> = ({ seed, color = '#D4AF37' }) => {
  const pts = useMemo(() => { const r = seeded(seed); let v = 50; return Array.from({ length: 16 }, () => { v = Math.max(10, Math.min(90, v + (r() - 0.45) * 22)); return v; }); }, [seed]);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${(i / 15) * 100},${100 - p}`).join(' ');
  return (<svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-8"><path d={d} fill="none" stroke={color} strokeWidth="3" vectorEffect="non-scaling-stroke" /></svg>);
};

/** Compteur qui bouge doucement, comme un vrai tableau en direct */
function useLive(base: number, jitter: number, ms: number) {
  const [v, setV] = useState(base);
  useEffect(() => { const t = setInterval(() => setV((x) => Math.max(0, x + Math.round((Math.random() - 0.4) * jitter))), ms); return () => clearInterval(t); }, [jitter, ms]);
  return v;
}

/** Liste paginée : squelette au premier affichage, « Charger plus » lent qui échoue parfois */
function LazyList<T extends { id: string }>({ rows, render, onRow, first = 6 }: { rows: T[]; render: (r: T) => React.ReactNode; onRow: (r: T) => void; first?: number }) {
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(first);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const tries = useRef(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; wait(1200, 2600).then(() => alive.current && setReady(true)); return () => { alive.current = false; }; }, []);
  const more = async () => {
    setStatus('loading'); await wait(3000, 5500); if (!alive.current) return;
    tries.current += 1;
    if (tries.current % 2 === 1) { setStatus('error'); return; }
    setVisible((v) => Math.min(rows.length, v + 6)); setStatus('idle');
  };
  if (!ready) return <Skeleton rows={5} />;
  return (
    <div className="flex flex-col gap-2">
      {rows.slice(0, visible).map((r) => (
        <button key={r.id} type="button" onClick={() => onRow(r)} className="text-left p-3.5 rounded-2xl bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 hover:border-[#D4AF37]/50 hover:from-white/[0.09] text-[13px] leading-snug shadow-sm transition-colors cursor-pointer">{render(r)}</button>
      ))}
      {status === 'loading' && <Spin text="Chargement des données…" />}
      {status === 'error' && <div className="text-xs text-rose-300 py-1">Le serveur a mis trop de temps à répondre (504). Réessaie.</div>}
      {visible < rows.length && status !== 'loading' && (
        <button type="button" onClick={more} className="h-11 rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/5 text-[#D4AF37] text-xs font-bold tracking-wide hover:bg-[#D4AF37]/10 cursor-pointer">Charger plus ({rows.length - visible} restants)</button>
      )}
    </div>
  );
}

const Card: React.FC<{ title: string; right?: React.ReactNode; children: React.ReactNode }> = ({ title, right, children }) => (
  <div className="p-4 rounded-3xl bg-gradient-to-b from-[#0F1420] to-[#0A0D14] border border-white/10 shadow-xl shadow-black/40 space-y-3.5">
    <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.14em] text-white"><span className="h-3.5 w-1 rounded-full bg-[#D4AF37]" />{title}</h3>{right}</div>
    {children}
  </div>
);

export const FounderTrapView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [tab, setTab] = useState<TabId>('apercu');
  const [loadingTab, setLoadingTab] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // horloge
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const clock = now.toLocaleTimeString('fr-FR');
  const date = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // chiffres qui bougent
  const online = useLive(142, 5, 4000);
  const incidents = useLive(43, 2, 7000);
  const sos = useLive(2, 1, 12000);
  const revenue = useLive(412500, 1500, 9000);

  // fil d'activité qui s'allonge
  const FEED_BASE = useMemo(() => [
    ['Nouvel incident confirmé à Cocody', 2], ['Veilleur-374-218 a atteint le niveau 6', 5], ['Paiement Orange Money reçu : 5 000 F', 9],
    ['Alerte « Zone inondée » diffusée à Yopougon', 14], ['Nouvelle inscription : Abengourou', 21], ['Message support en attente', 33],
  ] as Array<[string, number]>, []);
  const [feed, setFeed] = useState(FEED_BASE);
  useEffect(() => {
    const extra = ['Nouvel incident signalé à Abobo', 'Veilleur-512-880 a confirmé un incident', 'Connexion Google réussie', 'Rechargement de jetons : 2 000 F'];
    const t = setInterval(() => setFeed((f) => [[extra[Math.floor(Math.random() * extra.length)], 0] as [string, number], ...f.map(([x, m]) => [x, m + 1] as [string, number])].slice(0, 9)), 22000);
    return () => clearInterval(t);
  }, []);

  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const goTab = async (t: TabId) => {
    if (t === tab || loadingTab) return;
    setNotice(null); setLoadingTab(true);
    await wait(1500, 3200);
    if (!alive.current) return;
    setTab(t); setLoadingTab(false);
  };

  // action « réseau instable » : la 1re tentative échoue, la 2e annonce une session expirée
  const tries = useRef<Record<string, number>>({});
  const act = async (key: string, label: string) => {
    if (busy) return;
    setBusy(label); setNotice(null);
    await wait(3500, 7000);
    if (!alive.current) return;
    setBusy(null);
    tries.current[key] = (tries.current[key] || 0) + 1;
    setNotice(tries.current[key] % 2 === 1 ? `${label} : réseau instable (code 504). Réessaie dans un instant.` : `${label} : ta session partagée a expiré. Reconnecte-toi pour continuer.`);
  };

  // recherche
  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(12);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!query.trim()) { setSearching(false); return; }
    setSearching(true);
    const t = setTimeout(() => { setSearching(false); setIdx((p) => Math.min(34, p + 1)); }, 3200);
    return () => clearTimeout(t);
  }, [query]);

  // export
  const [exp, setExp] = useState<number | null>(null);
  const [expErr, setExpErr] = useState(false);
  useEffect(() => {
    if (exp === null) return;
    const t = setInterval(() => setExp((p) => (p === null || p >= 96 ? p : Math.min(96, p + 1 + Math.floor(Math.random() * 2)))), 1100);
    return () => clearInterval(t);
  }, [exp === null]);
  useEffect(() => {
    if (exp === null || exp < 96) return;
    const t = setTimeout(() => { setExp(null); setExpErr(true); }, 25000);
    return () => clearTimeout(t);
  }, [exp]);

  // code de confirmation : toujours refusé après une longue attente
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault(); if (codeBusy) return;
    setCodeBusy(true); setCodeMsg(null);
    await wait(6000, 9500);
    if (!alive.current) return;
    setCodeBusy(false); setCode(''); setCodeMsg('Code invalide ou expiré. Un nouveau code vient d’être envoyé par SMS.');
  };
  const askCode = (what: string) => { setCodeMsg(null); setCode(''); setCodeFor(what); };

  // fiche utilisateur
  const [profile, setProfile] = useState<(typeof USERS)[number] | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const openProfile = async (u: (typeof USERS)[number]) => { setProfile(u); setProfileReady(false); await wait(2200, 4200); if (alive.current) setProfileReady(true); };

  // conversation support
  const [conv, setConv] = useState<string | null>(null);
  const [convState, setConvState] = useState<'loading' | 'error'>('loading');
  const openConv = async (id: string) => { setConv(id); setConvState('loading'); await wait(4000, 7000); if (alive.current) setConvState('error'); };

  const users = useMemo(() => USERS, []);

  return (
    <div className="fixed inset-0 z-[500] overflow-y-auto bg-[radial-gradient(ellipse_at_top,#1a1405_0%,#07080c_45%,#050505_100%)] text-white antialiased">
      <div className="max-w-3xl desktop:max-w-6xl mx-auto px-4 desktop:px-8 py-5 flex flex-col gap-5 pb-24">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-xs font-semibold text-gray-300 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 cursor-pointer"><ArrowLeft className="w-4 h-4" /> Retour</button>
          <div className="relative h-9 w-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center"><Bell className="w-4 h-4 text-[#D4AF37]" /><span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-[9px] font-black flex items-center justify-center">3</span></div>
        </div>

        <div className="p-5 rounded-3xl bg-gradient-to-br from-[#1b1606] via-[#0D1018] to-[#0A0D14] border border-[#D4AF37]/40 shadow-2xl shadow-[#D4AF37]/10 space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 shrink-0 rounded-2xl bg-gradient-to-br from-[#D4AF37]/30 to-[#D4AF37]/5 border border-[#D4AF37]/50 shadow-lg shadow-[#D4AF37]/20 flex items-center justify-center"><Crown className="w-6 h-6 text-[#D4AF37]" /></div>
            <div className="min-w-0">
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[10px] font-mono font-black text-[#D4AF37] uppercase tracking-widest bg-[#D4AF37]/20 px-2.5 py-0.5 rounded-full border border-[#D4AF37]/40">AfriSOS · Cockpit Fondateur</span>
                <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30">● Accès souverain vérifié</span>
              </div>
              <h1 className="text-2xl font-black font-serif tracking-wide mt-1.5">Bonjour, Fondateur</h1>
            </div>
          </div>
          <div className="flex items-end justify-between border-t border-white/10 pt-3 font-mono">
            <div><div className="text-[9.5px] text-gray-400 uppercase font-bold">Horloge souveraine</div><div className="text-lg font-black text-[#D4AF37] tracking-wider">{clock}</div></div>
            <div className="text-[11px] text-gray-400 capitalize text-right">{date}</div>
          </div>
        </div>

        <div className="flex flex-col gap-5 desktop:grid desktop:grid-cols-[230px_minmax(0,1fr)] desktop:items-start desktop:gap-6">
        <div className="flex gap-2 overflow-x-auto no-scrollbar p-1.5 rounded-full bg-white/[0.04] border border-white/10 sticky top-2 z-10 backdrop-blur desktop:flex-col desktop:overflow-visible desktop:rounded-3xl desktop:p-2 desktop:top-4">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => goTab(t.id)} className={`shrink-0 px-3.5 py-2 rounded-full desktop:rounded-2xl desktop:w-full desktop:text-left desktop:py-3 text-xs font-bold border transition-colors cursor-pointer ${tab === t.id ? 'bg-gradient-to-b from-[#E6C75A] to-[#D4AF37] text-black border-[#D4AF37] shadow-md shadow-[#D4AF37]/30' : 'bg-transparent text-gray-300 border-transparent hover:bg-white/5'}`}>{t.label}</button>
          ))}
        </div>

        <div className="flex flex-col gap-5 min-w-0">
        {notice && <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 leading-relaxed">{notice}</div>}
        {busy && <Spin text={`${busy}…`} />}

        {loadingTab ? <Skeleton rows={5} /> : (
          <>
            {tab === 'apercu' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 desktop:grid-cols-4 gap-3">
                  {[['En ligne maintenant', fmt(online), 11, '+4 %'], ['Incidents du jour', fmt(incidents), 12, '+12 %'], ['SOS actifs', fmt(sos), 13, '−1'], ['Revenus du mois', `${fmt(revenue)} F`, 14, '+8 %']].map(([l, v, s, tr]) => (
                    <div key={l as string} className="p-4 rounded-2xl bg-gradient-to-b from-[#111725] to-[#0A0D14] border border-white/10 shadow-lg shadow-black/30">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{l}</div>
                      <div className="text-2xl font-black mt-1 tabular-nums">{v}</div>
                      <Spark seed={s as number} />
                      <div className="inline-block text-[10px] text-emerald-300 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">{tr}</div>
                    </div>
                  ))}
                </div>
                <Card title="Activité récente" right={<span className="text-[10px] font-mono text-emerald-400">● en direct</span>}>
                  <div className="flex flex-col gap-1.5">
                    {feed.map(([txt, m], i) => (
                      <div key={`${i}-${txt}`} className="flex items-center justify-between gap-2 text-xs border-b border-white/5 pb-2 last:border-0"><span className="text-gray-200">{txt}</span><span className="text-gray-500 shrink-0 ml-2">{m === 0 ? 'à l’instant' : `il y a ${m} min`}</span></div>
                    ))}
                  </div>
                </Card>
                <Card title="Santé du système">
                  {[['API publique', 99.9, 'ok'], ['Base de données', 99.7, 'ok'], ['Notifications push', 97.2, 'ok'], ['Envoi de SMS', 61.4, 'warn']].map(([n, p, s]) => (
                    <div key={n as string} className="text-xs"><div className="flex justify-between mb-1"><span className="text-gray-300">{n}</span><span className={s === 'ok' ? 'text-emerald-400' : 'text-amber-300'}>{p}% {s === 'warn' ? '· dégradé' : ''}</span></div><div className="h-2 rounded-full bg-white/10 overflow-hidden"><div className={`h-full rounded-full ${s === 'ok' ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${p}%` }} /></div></div>
                  ))}
                </Card>
              </div>
            )}

            {tab === 'users' && (
              <div className="flex flex-col gap-3">
                <div className="relative"><Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-4" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un pseudo, un e-mail, une ville…" className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-sm placeholder:text-gray-500 focus:outline-none focus:border-[#D4AF37]" /></div>
                {query.trim() ? (searching ? <Spin text="Recherche en cours…" /> : <div className="text-xs text-amber-200 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">Les résultats ne sont pas encore disponibles : l’index de recherche est en cours de reconstruction ({idx} %).</div>) : (
                  <LazyList rows={users} onRow={openProfile} render={(u) => (
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 shrink-0 rounded-full bg-gradient-to-br from-[#D4AF37]/35 to-[#D4AF37]/10 border border-[#D4AF37]/30 text-[#D4AF37] font-black flex items-center justify-center">{u.pseudo.charAt(9)}</div>
                      <div className="flex-1 min-w-0"><div className="font-bold truncate">{u.pseudo}</div><div className="text-gray-400">{u.ville} · niveau {u.niveau} · vu {u.vu}</div></div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${u.actif ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>{u.actif ? 'Actif' : 'Suspendu'}</span>
                    </div>
                  )} />
                )}
              </div>
            )}

            {tab === 'moderation' && (
              <div className="flex flex-col gap-3">
                <div className="text-xs font-semibold text-gray-300 px-1">12 signalements en attente de décision</div>
                <LazyList rows={REPORTS} first={5} onRow={() => {}} render={(m) => (
                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between"><span className="font-bold">{m.type}</span><span className="text-gray-400">{m.zone}</span></div>
                    <div className="text-gray-400">Par {m.auteur} · {m.conf} confirmation(s) · {m.contest} contestation(s)</div>
                    <div className="flex gap-2">
                      <span role="button" onClick={(e) => { e.stopPropagation(); act(`ok${m.id}`, 'Validation du signalement'); }} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow shadow-emerald-900/40">Valider</span>
                      <span role="button" onClick={(e) => { e.stopPropagation(); act(`no${m.id}`, 'Rejet du signalement'); }} className="px-4 py-2 rounded-xl bg-white/5 border border-rose-500/50 text-rose-300 text-xs font-bold">Rejeter</span>
                    </div>
                  </div>
                )} />
              </div>
            )}

            {tab === 'alertes' && (
              <LazyList rows={ALERTS} onRow={() => askCode('la diffusion d’une alerte')} render={(a) => (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0"><div className="font-bold truncate">{a.titre}</div><div className="text-gray-400">{a.zone} · {fmt(a.vues)} vues</div></div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${a.niveau === 'Critique' ? 'bg-rose-500/20 text-rose-300' : a.niveau === 'Élevé' ? 'bg-orange-500/20 text-orange-300' : 'bg-amber-500/15 text-amber-300'}`}>{a.niveau}</span>
                </div>
              )} />
            )}

            {tab === 'territoire' && (
              <div className="flex flex-col gap-3">
                <div className="relative h-60 rounded-3xl overflow-hidden border border-white/10 bg-gradient-to-b from-[#0F1420] to-[#0A0D14] shadow-xl shadow-black/40">
                  <svg viewBox="0 0 100 60" className="w-full h-full">
                    {Array.from({ length: 11 }).map((_, i) => <line key={`v${i}`} x1={i * 10} y1="0" x2={i * 10} y2="60" stroke="#1f2937" strokeWidth="0.3" />)}
                    {Array.from({ length: 7 }).map((_, i) => <line key={`h${i}`} x1="0" y1={i * 10} x2="100" y2={i * 10} stroke="#1f2937" strokeWidth="0.3" />)}
                    {[[22, 18], [47, 30], [70, 22], [35, 44], [82, 40], [58, 12]].map(([x, y], i) => (<circle key={i} cx={x} cy={y} r="2.2" fill={i % 3 === 0 ? '#f43f5e' : '#D4AF37'} opacity="0.8"><animate attributeName="r" values="1.6;3.2;1.6" dur={`${2 + i * 0.4}s`} repeatCount="indefinite" /></circle>))}
                  </svg>
                  <div className="absolute inset-x-0 bottom-0 px-3 py-2.5 bg-black/70 backdrop-blur text-[11px] text-gray-300 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Chargement des tuiles cartographiques… 35 %</div>
                </div>
                <LazyList rows={ZONES.map((z, i) => ({ id: `z${i}`, z, score: 28 + ((i * 17) % 60) }))} onRow={() => act('zone', 'Ouverture de la zone')} render={(z) => (
                  <div className="flex items-center justify-between"><span className="font-bold">{z.z}</span><span className="text-gray-400">Indice de risque : <span className={z.score > 60 ? 'text-rose-300' : 'text-amber-200'}>{z.score}/100</span></span></div>
                )} />
              </div>
            )}

            {tab === 'finance' && (
              <div className="flex flex-col gap-3">
                <Card title="Revenus des 7 derniers jours">
                  <div>
                    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-28">
                      <defs><linearGradient id="trapbar" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#E6C75A" /><stop offset="100%" stopColor="#D4AF37" stopOpacity="0.25" /></linearGradient></defs>
                      {[10, 20, 30].map((y) => <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="#1f2937" strokeWidth="0.3" />)}
                      {[18, 26, 22, 34, 29, 38, 31].map((h, i) => <rect key={i} x={i * 14 + 3} y={40 - h} width="9" height={h} rx="1.5" fill="url(#trapbar)" />)}
                    </svg>
                    <div className="flex justify-between text-[10px] text-gray-500 px-1 mt-1">{['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => <span key={d}>{d}</span>)}</div>
                  </div>
                </Card>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs text-gray-400">Le détail d’un paiement demande une confirmation d’identité.</div>
                <LazyList rows={TX} onRow={() => askCode('le détail d’un paiement')} render={(p) => (
                  <div className="flex items-center justify-between"><div><div className="font-bold">{p.ref}</div><div className="text-gray-400">{p.moyen} · {p.quand}</div></div><span className="font-black">{fmt(p.montant)} F</span></div>
                )} />
              </div>
            )}

            {tab === 'support' && (
              <LazyList rows={CONVS} first={5} onRow={(c) => openConv(c.id)} render={(c) => (
                <div className="flex items-center justify-between gap-2"><div className="min-w-0"><div className="font-bold">{c.pseudo}</div><div className="text-gray-400 truncate">{c.extrait}</div></div><span className="text-gray-500 shrink-0">{c.quand}</span></div>
              )} />
            )}

            {tab === 'export' && (
              <div className="flex flex-col gap-3">
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs text-gray-300 leading-relaxed">Exporter la base des utilisateurs (CSV). Selon le volume, l’opération peut prendre plusieurs minutes.</div>
                {exp === null ? (
                  <button type="button" onClick={() => { setExpErr(false); setExp(0); }} className="h-12 rounded-2xl bg-gradient-to-b from-[#E6C75A] to-[#D4AF37] text-black text-sm font-extrabold shadow-lg shadow-[#D4AF37]/20 cursor-pointer">Lancer l’export</button>
                ) : (
                  <div className="flex flex-col gap-2"><div className="h-2.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-gradient-to-r from-[#B8922A] to-[#E6C75A] transition-all duration-1000" style={{ width: `${exp}%` }} /></div><div className="text-xs text-gray-400">{exp < 96 ? `Préparation du fichier… ${exp} %` : 'Finalisation… ne ferme pas cette page.'}</div></div>
                )}
                {expErr && <div className="text-xs text-rose-300">Le serveur n’a pas répondu à temps (504). Relance l’export.</div>}
              </div>
            )}
          </>
        )}
        </div>
        </div>
      </div>

      {profile && (
        <div className="fixed inset-0 z-[505] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#121827] to-[#0A0D14] border border-[#D4AF37]/40 shadow-2xl p-5 flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center"><div className="font-black font-serif">{profile.pseudo}</div><button type="button" onClick={() => setProfile(null)} className="text-gray-400 text-lg cursor-pointer">✕</button></div>
            {!profileReady ? <Skeleton rows={4} /> : (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[['E-mail', profile.mail], ['Ville', profile.ville], ['Niveau', String(profile.niveau)], ['XP', fmt(profile.xp)], ['Signalements', String(profile.signalements)], ['Inscrit le', profile.depuis]].map(([k, v]) => (
                    <div key={k} className="p-3 rounded-2xl bg-white/5 border border-white/10"><div className="text-gray-500 text-[10px] uppercase tracking-wider">{k}</div><div className="font-bold">{v}</div></div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {['Suspendre', 'Réinitialiser le mot de passe', 'Voir l’historique'].map((b) => (<button key={b} type="button" onClick={() => act(`${profile.id}${b}`, b)} className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/10 text-xs font-bold cursor-pointer">{b}</button>))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {conv && (
        <div className="fixed inset-0 z-[505] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#121827] to-[#0A0D14] border border-[#D4AF37]/40 shadow-2xl p-5 flex flex-col gap-4">
            <div className="flex justify-between items-center"><div className="font-black font-serif">Conversation</div><button type="button" onClick={() => setConv(null)} className="text-gray-400 text-lg cursor-pointer">✕</button></div>
            {convState === 'loading' ? <Spin text="Chargement de la conversation…" /> : <div className="text-xs text-rose-300">Impossible de charger les messages pour le moment (503). Réessaie plus tard.</div>}
          </div>
        </div>
      )}

      {codeFor && (
        <div className="fixed inset-0 z-[510] bg-black/75 backdrop-blur-sm flex items-center justify-center p-5">
          <form onSubmit={submitCode} className="w-full max-w-sm p-6 rounded-3xl bg-gradient-to-b from-[#1b1606] to-[#0F0C05] border border-[#D4AF37]/40 shadow-2xl flex flex-col gap-3.5">
            <div className="text-sm font-bold text-[#D4AF37]">Confirmation d’identité</div>
            <div className="text-xs text-gray-300">Pour accéder à {codeFor}, entre le code à 6 chiffres envoyé par SMS.</div>
            <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="000000" className="px-3.5 py-3 rounded-xl bg-white/5 border border-white/10 text-center tracking-[0.4em] text-lg focus:outline-none focus:border-[#D4AF37]" />
            {codeBusy && <Spin text="Vérification…" />}
            {codeMsg && <div className="text-xs text-rose-300">{codeMsg}</div>}
            <button type="submit" disabled={codeBusy || code.length < 6} className="h-12 rounded-2xl bg-gradient-to-b from-[#E6C75A] to-[#D4AF37] text-black text-sm font-extrabold disabled:opacity-40 cursor-pointer">Valider</button>
            <button type="button" onClick={() => setCodeFor(null)} className="text-[11px] text-gray-500 underline self-center cursor-pointer">Annuler</button>
          </form>
        </div>
      )}
    </div>
  );
};
