import React, { useCallback, useEffect, useState } from 'react';
import { X, Copy, Crown, Trash2, UserX, UserCheck, Coins, RefreshCw, Image as ImageIcon, AlertTriangle, ShieldAlert, Mail, Phone, MapPin, Clock, Heart, MessageCircle } from 'lucide-react';
import { auth } from '../../config/firebase';

/** Nom lisible d'un appareil à partir de son user agent. */
function deviceName(ua: string): string {
  const s = ua || '';
  const os = /Android/i.test(s) ? 'Android' : /iPhone|iPad|iPod/i.test(s) ? 'iPhone / iPad' : /Windows/i.test(s) ? 'Windows' : /Mac OS X|Macintosh/i.test(s) ? 'Mac' : /Linux/i.test(s) ? 'Linux' : '';
  const br = /SamsungBrowser/i.test(s) ? 'Samsung Internet' : /Edg\//i.test(s) ? 'Edge' : /OPR\/|Opera/i.test(s) ? 'Opera' : /Firefox|FxiOS/i.test(s) ? 'Firefox' : /Chrome|CriOS/i.test(s) ? 'Chrome' : /Safari/i.test(s) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(' · ') || 'Appareil';
}

export interface DossierUser { id: string; name: string; email: string; photoURL?: string; role: string; displayRole?: string; status: 'ACTIVE' | 'SUSPENDED'; city: string; trustScore: number }

interface Props {
  user: DossierUser;
  isSupremeTarget: boolean;
  trustIndex: number | null;
  onClose: () => void;
  onToggleSuspend: (reason: string) => Promise<boolean>;
  onTrashed: () => void;
  onGrantTokens: () => void;
  onPromote: () => void;
  onRevoke: () => void;
  notify: (msg: string) => void;
}

const fmtDate = (s?: string) => {
  if (!s) return '—';
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const ago = (s?: string) => {
  if (!s) return '';
  const t = new Date(s).getTime();
  if (Number.isNaN(t)) return '';
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  return d < 30 ? `il y a ${d} j` : '';
};

async function api(method: 'GET' | 'POST', path: string, body?: any): Promise<{ ok: boolean; data: any }> {
  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && data?.success !== false, data };
  } catch {
    return { ok: false, data: { error: 'Connexion impossible. Réessaie.' } };
  }
}

const Row: React.FC<{ k: React.ReactNode; v: React.ReactNode }> = ({ k, v }) => (
  <div className="flex justify-between gap-3 py-1.5 border-b border-[#E5E0D5] dark:border-gray-800/80 last:border-0">
    <span className="text-[#6B6661] dark:text-gray-400 shrink-0">{k}</span>
    <span className="text-[#171513] dark:text-white font-bold text-right break-all">{v}</span>
  </div>
);
const Stat: React.FC<{ n: number | string; l: string }> = ({ n, l }) => (
  <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-center">
    <div className="text-base font-black text-[#171513] dark:text-white">{n}</div>
    <div className="text-[10px] font-mono uppercase text-[#6B6661] dark:text-gray-400">{l}</div>
  </div>
);
const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-2">
    <div className="text-[10px] font-mono font-extrabold uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">{title}</div>
    {children}
  </div>
);

export const UserDossierModal: React.FC<Props> = ({ user, isSupremeTarget, trustIndex, onClose, onToggleSuspend, onTrashed, onGrantTokens, onPromote, onRevoke, notify }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<null | 'suspend' | 'trash'>(null);
  const [reason, setReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [chatMsgs, setChatMsgs] = useState<Array<{ sender: string; text: string; timestamp: string }> | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatInfo, setChatInfo] = useState('');
  const [localStatus, setLocalStatus] = useState(user.status);
  const [tab, setTab] = useState<'profil' | 'boutique' | 'activite' | 'assistance' | 'raphael' | 'actions'>('profil');
  // Assistance : conversations du citoyen (ouvertes + archives), lecture seule
  const [supConvs, setSupConvs] = useState<null | Array<{ id: string; status: string; createdAt: string; updatedAt: string; closedAt: string; preview: string }>>(null);
  const [supErr, setSupErr] = useState('');
  const [supOpenId, setSupOpenId] = useState<string | null>(null);
  const [supMsgs, setSupMsgs] = useState<Record<string, Array<{ id: string; from: string; text: string; at: string }> | 'loading' | 'error'>>({});
  const [debitAmount, setDebitAmount] = useState('');
  const [debitReason, setDebitReason] = useState('');
  const [debitBusy, setDebitBusy] = useState(false);
  const [debitMsg, setDebitMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await api('GET', `/api/admin/users/${encodeURIComponent(user.id)}/dossier`);
    if (r.ok) setData(r.data); else setErr(r.data.error || 'Fiche impossible à charger.');
    setLoading(false);
  }, [user.id]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (tab !== 'assistance' || supConvs !== null) return;
    let alive = true;
    (async () => {
      const r = await api('GET', `/api/admin/users/${encodeURIComponent(user.id)}/support`);
      if (!alive) return;
      if (r.ok) { setSupConvs(r.data.conversations || []); setSupErr(''); } else { setSupErr(r.data.error || 'Lecture impossible.'); }
    })();
    return () => { alive = false; };
  }, [tab, supConvs, user.id]);

  const toggleSupConv = async (convId: string) => {
    if (supOpenId === convId) { setSupOpenId(null); return; }
    setSupOpenId(convId);
    if (Array.isArray(supMsgs[convId])) return;
    setSupMsgs(m => ({ ...m, [convId]: 'loading' }));
    const r = await api('GET', `/api/admin/users/${encodeURIComponent(user.id)}/support/${encodeURIComponent(convId)}`);
    setSupMsgs(m => ({ ...m, [convId]: r.ok ? (r.data.messages || []) : 'error' }));
  };

  const acc = data?.account;
  const protectedAcc = isSupremeTarget || !!data?.protectedAccount;
  const confirmWord = (acc?.email || user.email || user.id || '').trim();

  const doSuspend = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await onToggleSuspend(reason);
    setBusy(false);
    if (ok) { setLocalStatus((s) => (s === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')); setConfirmMode(null); setReason(''); load(); }
  };
  const doTrash = async () => {
    if (busy) return;
    setBusy(true);
    const r = await api('POST', `/api/admin/users/${encodeURIComponent(user.id)}/trash`, { confirm: confirmText });
    setBusy(false);
    if (r.ok) { notify(`Compte ${user.name} mis en corbeille (restaurable 30 jours).`); onTrashed(); }
    else notify(r.data.error || 'Échec de la mise en corbeille.');
  };
  const doDebit = async () => {
    const n = Math.floor(Number(debitAmount));
    if (!(n >= 1)) { setDebitMsg('Indique un nombre de jetons.'); return; }
    if (debitReason.trim().length < 8) { setDebitMsg('Motif obligatoire (8 caractères minimum).'); return; }
    if (!window.confirm(`Retirer ${n} jeton${n > 1 ? 's' : ''} à ${user.name} ?`)) return;
    setDebitBusy(true); setDebitMsg('');
    const r = await api('POST', `/api/admin/users/${encodeURIComponent(user.id)}/tokens/debit`, { amount: n, reason: debitReason.trim() });
    setDebitBusy(false);
    if (r.ok) { setDebitAmount(''); setDebitReason(''); notify(`${n} jeton(s) retiré(s). Nouveau solde : ${r.data.newBalance}.`); load(); }
    else setDebitMsg(r.data?.error || 'Retrait impossible.');
  };
  const copy = (txt: string) => { try { navigator.clipboard?.writeText(txt); notify('Copié.'); } catch { /* sans gravité */ } };

  const btn = 'w-full py-2.5 rounded-xl font-bold text-xs cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-40';

  const readRaphaelChat = async () => {
    const motif = window.prompt('Motif de la lecture (obligatoire, il sera enregistré dans le journal) :');
    if (!motif || motif.trim().length < 8) { setChatInfo('Motif trop court (8 caractères minimum). Rien n\'a été lu.'); return; }
    setChatBusy(true); setChatInfo(''); setChatMsgs(null);
    const r = await api('POST', `/api/admin/users/${encodeURIComponent(user.id)}/raphael-chat`, { reason: motif.trim() });
    setChatBusy(false);
    if (r.ok) { setChatMsgs(r.data.messages || []); setChatInfo(r.data.count ? '' : 'Aucune conversation enregistrée.'); }
    else setChatInfo(r.data?.error || 'Lecture impossible.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
      <div className="bg-white dark:bg-[#0C0F17] border border-[#E5E0D5] dark:border-[#D4AF37]/50 rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 space-y-5 shadow-2xl relative">
        <button onClick={onClose} aria-label="Fermer" className="absolute top-4 right-4 text-[#6B6661] dark:text-gray-400 hover:text-black dark:hover:text-white p-1.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 cursor-pointer"><X className="w-4 h-4" /></button>

        {/* En-tête */}
        <div className="flex items-center gap-3 pr-10">
          <div className="w-14 h-14 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] font-black text-lg overflow-hidden shrink-0">
            {user.photoURL ? <img src={user.photoURL} alt={user.name} className="w-full h-full object-cover" /> : user.name.substring(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h4 className="text-base font-black text-[#171513] dark:text-white font-serif truncate">{user.name}</h4>
            {acc?.pseudo && <p className="text-[11px] text-[#57524D] dark:text-gray-300">Pseudo public : <b>{acc.pseudo}</b></p>}
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${localStatus === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' : 'bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30'}`}>{localStatus === 'ACTIVE' ? 'Actif' : 'Suspendu'}</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase bg-[#FAF7F0] dark:bg-gray-800 text-[#57524D] dark:text-gray-300 border border-[#E5E0D5] dark:border-gray-700">{user.displayRole === 'COFOUNDER' ? '👑 Cofondateur' : user.role}</span>
              {data?.trash && <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">En corbeille</span>}
            </div>
          </div>
        </div>

        {/* Compartiments (défilement horizontal) */}
        <div role="tablist" data-testid="dossier-tabs" className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1" style={{ scrollbarWidth: 'none' }}>
          {([['profil', '👤 Profil'], ['boutique', '🛍️ Boutique & jetons'], ['activite', '📝 Activité'], ['assistance', '💬 Assistance'], ['raphael', '🤖 Raphaël'], ['actions', '⚙️ Actions']] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} data-testid={`dossier-tab-${id}`} onClick={() => setTab(id)}
              className={`shrink-0 min-h-[44px] px-4 rounded-full text-xs font-bold cursor-pointer border ${tab === id ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-[#FAF7F0] dark:bg-gray-900 text-[#171513] dark:text-gray-200 border-[#E5E0D5] dark:border-gray-700'}`}>{label}</button>
          ))}
        </div>

        {loading && <div className="text-xs text-center text-gray-500 py-6 flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Chargement de la fiche…</div>}
        {err && <div className="text-xs text-rose-500 font-bold flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {err} <button onClick={load} className="underline cursor-pointer">Réessayer</button></div>}

        {data && (
          <>
            {/* Chiffres clés */}
            {tab === 'profil' && <div className="grid grid-cols-4 gap-2">
              <Stat n={data.activity.publicationsCount} l="Publis" />
              <Stat n={data.activity.incidentsCount} l="Signal." />
              <Stat n={data.activity.sosCount} l="SOS" />
              <Stat n={data.money.tokens} l="Jetons" />
            </div>}

            {tab === 'profil' && <Section title="Compte">
              <div className="text-xs font-mono bg-[#FAF7F0] dark:bg-black/50 px-3 py-1 rounded-2xl border border-[#E5E0D5] dark:border-gray-800">
                <Row k={<span className="flex items-center gap-1"><Clock className="w-3 h-3" />Inscrit le</span> } v={<>{fmtDate(acc.createdAt)} <span className="text-[10px] text-emerald-600 dark:text-emerald-400">{ago(acc.createdAt)}</span></>} />
                <Row k="Dernière connexion" v={<>{fmtDate(acc.lastSeenAt)} <span className="text-[10px] text-gray-500">{ago(acc.lastSeenAt)}</span></>} />
                <Row k={<span className="flex items-center gap-1"><Mail className="w-3 h-3" />E-mail</span> } v={<>{acc.email || '—'} {data.auth && <span className={`text-[10px] ${data.auth.emailVerified ? 'text-emerald-600' : 'text-amber-600'}`}>{data.auth.emailVerified ? '✓ vérifié' : 'non vérifié'}</span>}</>} />
                <Row k={<span className="flex items-center gap-1"><Phone className="w-3 h-3" />Téléphone</span> } v={acc.phone ? <>{acc.phone} <span className={`text-[10px] ${acc.phoneVerified ? 'text-emerald-600' : 'text-gray-500'}`}>{acc.phoneVerified ? '✓ vérifié' : 'non vérifié'}</span></> : '—'} />
                <Row k={<span className="flex items-center gap-1"><MapPin className="w-3 h-3" />Ville</span> } v={acc.city || '—'} />
                <Row k="Quartier choisi" v={acc.homeZone || 'Pas encore choisi'} />
                <Row k="Notifications" v={(data.notifications?.devices || 0) > 0 ? `Activées (${data.notifications.devices} appareil${data.notifications.devices > 1 ? 's' : ''})` : 'Non activées'} />
                <Row k="Connexion via" v={data.auth?.providers?.length ? data.auth.providers.map((p: string) => p.replace('.com', '')).join(', ') : '—'} />
                <Row k="Confiance" v={<>{acc.trustScore ?? user.trustScore}% {trustIndex !== null && <span className="text-[10px] text-gray-500">· fiabilité {trustIndex}/100</span>}</>} />
                {acc.suspendedReason && <Row k="Motif de suspension" v={acc.suspendedReason} />}
                {data.trash && <Row k="Suppression prévue" v={fmtDate(data.trash.scheduledFor)} />}
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="text-[#6B6661] dark:text-gray-400">Identifiant</span>
                  <button onClick={() => copy(user.id)} className="flex items-center gap-1 text-[10px] text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer break-all text-right">{user.id} <Copy className="w-3 h-3 shrink-0" /></button>
                </div>
              </div>
            </Section>}

            {tab === 'profil' && <Section title={`Appareils connectés (${(data.devices || []).length})`}>
              <div className="text-xs bg-[#FAF7F0] dark:bg-black/50 px-3 py-2 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 space-y-1.5">
                {(data.devices || []).length === 0 ? <p className="text-gray-500">Aucun appareil inscrit aux notifications.</p> : (data.devices || []).map((d: any) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 border-b border-[#E5E0D5] dark:border-gray-800 last:border-0 pb-1.5 last:pb-0">
                    <span className="font-bold">{deviceName(d.userAgent)}</span>
                    <span className="text-[10px] text-gray-500 text-right">inscrit le {fmtDate(d.registeredAt)}</span>
                  </div>
                ))}
                <p className="text-[10px] text-gray-500 pt-1">Dernière connexion au compte : {fmtDate(acc.lastSeenAt)} {ago(acc.lastSeenAt)}{data.auth?.lastRefreshAt ? ` · dernière activité de session : ${fmtDate(data.auth.lastRefreshAt)}` : ''}</p>
              </div>
            </Section>}

            {tab === 'profil' && <Section title="Localisation">
              <div className="text-xs bg-[#FAF7F0] dark:bg-black/50 px-3 py-2 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 space-y-1.5">
                <p><span className="text-gray-500">Ville :</span> <b>{data.places?.city || '—'}</b></p>
                <p><span className="text-gray-500">Quartier choisi :</span> <b>{data.places?.home || '—'}</b></p>
                <p className="text-[10px] text-gray-500 pt-1">Dernières positions connues (alertes SOS) :</p>
                {(data.places?.sos || []).length === 0 ? <p className="text-gray-500">Aucune position enregistrée : l'application ne suit pas les citoyens en continu.</p> : (data.places.sos || []).map((p: any, i: number) => (
                  <div key={i} className="flex items-center justify-between gap-2">
                    <span>{fmtDate(p.at)} · {p.place || p.city || 'Lieu inconnu'}{p.accuracy ? ` (±${p.accuracy} m)` : ''}</span>
                    {p.lat !== null && p.lng !== null && <a href={`https://www.google.com/maps?q=${p.lat},${p.lng}`} target="_blank" rel="noopener noreferrer" className="shrink-0 underline text-[#8A6A12] dark:text-[#D4AF37]">Carte</a>}
                  </div>
                ))}
              </div>
            </Section>}

            {tab === 'boutique' && (
              <>
                <Section title="Jetons">
                  <div className={protectedAcc && (data.tokenRegister?.testBalance ?? 0) > 0 ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 gap-2'}>
                    <Stat n={data.money.tokens} l="Solde de jetons" />
                    {protectedAcc && (data.tokenRegister?.testBalance ?? 0) > 0 && <Stat n={data.tokenRegister.testBalance} l="Solde de test (Fondateur)" />}
                  </div>
                  {protectedAcc && (data.tokenRegister?.testBalance ?? 0) > 0 && <p className="text-[11px] text-[#57524D] dark:text-gray-300">Le solde de test existe uniquement pour le compte Fondateur. Il ne se mélange pas au solde réel.</p>}
                </Section>
                <Section title="Abonnement et achats">
                  <div className="text-xs font-mono bg-[#FAF7F0] dark:bg-black/50 px-3 py-1 rounded-2xl border border-[#E5E0D5] dark:border-gray-800">
                    <Row k="Abonnement" v={data.money.subscription ? `${data.money.subscription.plan || '—'} (${data.money.subscription.status || '—'})` : 'Aucun'} />
                    {data.money.subscription?.expiresAt && <Row k="Expire le" v={fmtDate(data.money.subscription.expiresAt)} />}
                    <Row k="Crédit (F), ancien système" v={Number(data.money.credits || 0).toLocaleString('fr-FR')} />
                    <Row k="Articles de la boutique" v={data.tokenRegister?.inventoryCount ?? 0} />
                    <Row k="Code de parrainage" v={data.tokenRegister?.referralCode || '—'} />
                  </div>
                </Section>
                <Section title="Historique des jetons (40 derniers)">
                  {(data.tokenRegister?.ledger || []).length === 0 ? <p className="text-xs text-gray-500">Aucun mouvement.</p> : (
                    <div className="space-y-1.5">
                      {data.tokenRegister.ledger.map((l: any, i: number) => (
                        <div key={i} className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[#171513] dark:text-white break-words">{l.note || l.type}{l.testOnly && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-mono">TEST</span>}</div>
                            <div className="text-[11px] text-[#6B6661] dark:text-gray-400">{fmtDate(l.createdAt)} · solde {l.balanceAfter}</div>
                          </div>
                          <b className={l.amount >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>{l.amount > 0 ? '+' : ''}{l.amount}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
                <Section title="Retirer des jetons (tracé)">
                  <div className="space-y-2" data-testid="dossier-debit">
                    <input value={debitAmount} onChange={(e) => setDebitAmount(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Nombre de jetons à retirer" className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-black/40 border border-[#E5E0D5] dark:border-white/15 text-sm" />
                    <input value={debitReason} onChange={(e) => setDebitReason(e.target.value)} maxLength={200} placeholder="Motif obligatoire (visible dans l'historique)" className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-black/40 border border-[#E5E0D5] dark:border-white/15 text-sm" />
                    {debitMsg && <p className="text-xs font-bold text-red-600 dark:text-red-400">{debitMsg}</p>}
                    <button onClick={doDebit} disabled={debitBusy} className={btn + ' min-h-[44px] bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/40'}>{debitBusy ? '…' : 'Retirer ces jetons'}</button>
                  </div>
                </Section>
              </>
            )}

            {tab === 'activite' && <><Section title={`Publications (${data.activity.publicationsCount})`}>
              {data.activity.recentPublications.length === 0 ? <p className="text-xs text-gray-500">Aucune publication.</p> : (
                <div className="space-y-1.5">
                  {data.activity.recentPublications.map((p: any) => (
                    <div key={p.id} className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono text-gray-500"><ImageIcon className="w-3 h-3" /> {p.mediaType || 'Texte'} · {fmtDate(p.createdAt)} {p.status && p.status !== 'ACTIVE' && <b className="text-amber-600">· {p.status}</b>}</div>
                      <div className="text-[#171513] dark:text-white">{p.caption || <i className="text-gray-400">Sans légende</i>}</div>
                      <div className="flex items-center gap-3 text-[10px] text-gray-500"><span className="flex items-center gap-0.5"><Heart className="w-3 h-3" />{p.likes}</span><span className="flex items-center gap-0.5"><MessageCircle className="w-3 h-3" />{p.comments}</span></div>
                    </div>
                  ))}
                  {data.activity.publicationsCount > data.activity.recentPublications.length && <p className="text-[10px] text-gray-500">… et {data.activity.publicationsCount - data.activity.recentPublications.length} autre(s). Pour les modérer, utilise le Centre de modération.</p>}
                </div>
              )}
            </Section>

            <Section title={`Signalements (${data.activity.incidentsCount})`}>
              {data.activity.recentIncidents.length === 0 ? <p className="text-xs text-gray-500">Aucun signalement.</p> : (
                <div className="space-y-1.5">
                  {data.activity.recentIncidents.map((i: any) => (
                    <div key={i.id} className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs">
                      <div className="text-[10px] font-mono text-gray-500">{i.type} · {fmtDate(i.createdAt)} {i.status && `· ${i.status}`}</div>
                      <div className="text-[#171513] dark:text-white font-bold">{i.title || '—'}</div>
                    </div>
                  ))}
                </div>
              )}
            </Section>
            {data.activity.feedbackCount > 0 && <p className="text-[11px] text-gray-500">Retours / bugs envoyés : {data.activity.feedbackCount}</p>}</>}
          </>
        )}

        {tab === 'assistance' && <Section title={`Assistance · conversations${supConvs ? ` (${supConvs.length})` : ''}`}>
          <p className="text-[11px] text-[#57524D] dark:text-gray-300">Chaque conversation clôturée reste ici comme archive. Touche une ligne pour lire les messages.</p>
          {supErr && <p className="text-[11px] font-bold text-rose-500">{supErr}</p>}
          {supConvs === null && !supErr && <p className="text-[11px] text-gray-500 flex items-center gap-2"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Chargement…</p>}
          {supConvs && supConvs.length === 0 && <p className="text-[11px] text-gray-500">Aucune conversation avec l’assistance pour ce citoyen.</p>}
          <div className="space-y-2" data-testid="dossier-support-list">
            {(supConvs || []).map(c => {
              const closed = c.status === 'CLOSED';
              const label = closed ? 'Archive · clôturée' : c.status === 'ANSWERED' ? 'Répondue' : 'En attente';
              const cls = closed ? 'bg-gray-500/15 text-gray-600 dark:text-gray-300 border-gray-500/30' : c.status === 'ANSWERED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
              const open = supOpenId === c.id;
              const msgs = supMsgs[c.id];
              return (
                <div key={c.id} className="rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-black/40 overflow-hidden">
                  <button type="button" onClick={() => toggleSupConv(c.id)} aria-expanded={open} data-testid={`dossier-support-${c.id}`}
                    className="w-full min-h-[44px] p-3 text-left cursor-pointer space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>{label}</span>
                      <span className="text-[10px] text-[#6B6661] dark:text-gray-400">{fmtDate(c.createdAt)}{closed && c.closedAt ? ` → ${fmtDate(c.closedAt)}` : ''}</span>
                    </div>
                    {c.preview && <div className="text-[11px] text-[#171513] dark:text-gray-200 truncate">{c.preview}</div>}
                  </button>
                  {open && (
                    <div className="px-3 pb-3 space-y-1.5 max-h-80 overflow-y-auto">
                      {msgs === 'loading' && <p className="text-[11px] text-gray-500">Chargement des messages…</p>}
                      {msgs === 'error' && <p className="text-[11px] font-bold text-rose-500">Lecture impossible. Réessaie.</p>}
                      {Array.isArray(msgs) && msgs.length === 0 && <p className="text-[11px] text-gray-500">Aucun message.</p>}
                      {Array.isArray(msgs) && msgs.map(m => (
                        <div key={m.id} className={`text-[11px] p-2 rounded-lg ${m.from === 'user' ? 'bg-white dark:bg-white/10' : 'bg-[#D4AF37]/10'}`}>
                          <div className="text-[9px] uppercase font-bold text-[#6B6661] dark:text-gray-400">{m.from === 'user' ? 'Citoyen' : m.from === 'bot' ? 'Assistant auto' : 'Équipe'} · {fmtDate(m.at)}</div>
                          <div className="whitespace-pre-wrap break-words text-[#171513] dark:text-white">{m.text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Section>}

        {/* Actions */}
        {tab === 'raphael' && <Section title="Conversations avec Raphaël (accès tracé)">
          <p className="text-[11px] text-[#57524D] dark:text-gray-300 mb-2">Lecture privée : tu dois donner un motif, et chaque lecture est enregistrée dans le journal d'audit (10 lectures par heure au maximum).</p>
          <button onClick={readRaphaelChat} disabled={chatBusy} className={btn + ' bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40'}><MessageCircle className="w-4 h-4" /> {chatBusy ? '…' : 'Lire le chat (avec motif)'}</button>
          {chatInfo && <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 mt-2">{chatInfo}</p>}
          {chatMsgs && chatMsgs.length > 0 && (
            <div className="mt-2 max-h-72 overflow-y-auto space-y-1.5 p-2 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800">
              {chatMsgs.map((m, i) => (
                <div key={i} className={`text-[11px] p-2 rounded-lg ${m.sender === 'user' ? 'bg-white dark:bg-white/10' : 'bg-[#D4AF37]/10'}`}>
                  <div className="text-[9px] uppercase font-bold text-[#6B6661] dark:text-gray-400">{m.sender === 'user' ? 'Citoyen' : 'Raphaël'} · {fmtDate(m.timestamp)}</div>
                  <div className="whitespace-pre-wrap break-words text-[#171513] dark:text-white">{m.text}</div>
                </div>
              ))}
            </div>
          )}
        </Section>}

        {tab === 'actions' && <Section title="Actions">
          {protectedAcc ? (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2"><ShieldAlert className="w-4 h-4 shrink-0" /> Compte protégé : aucune sanction possible.</div>
          ) : confirmMode === 'suspend' ? (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
              <p className="text-xs font-bold text-[#171513] dark:text-white">{localStatus === 'ACTIVE' ? 'Suspendre ce compte ? Il sera déconnecté et ne pourra plus se reconnecter.' : 'Réactiver ce compte ?'}</p>
              {localStatus === 'ACTIVE' && <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Motif (facultatif)" className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/40 border border-[#E5E0D5] dark:border-white/15 text-xs" />}
              <div className="flex gap-2">
                <button onClick={doSuspend} disabled={busy} className={btn + ' bg-amber-500 text-black'}>{busy ? '…' : 'Confirmer'}</button>
                <button onClick={() => setConfirmMode(null)} className={btn + ' bg-black/5 dark:bg-white/10 text-[#171513] dark:text-white'}>Annuler</button>
              </div>
            </div>
          ) : confirmMode === 'trash' ? (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/40 space-y-2">
              <p className="text-xs font-bold text-red-700 dark:text-red-300">Mettre ce compte en corbeille ? Il est désactivé tout de suite et supprimé définitivement après 30 jours. Tu peux le restaurer avant.</p>
              <p className="text-[11px] text-[#57524D] dark:text-gray-300">Pour confirmer, retape : <b className="break-all">{confirmWord}</b></p>
              <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoCapitalize="none" autoCorrect="off" className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/40 border border-red-500/40 text-xs" />
              <div className="flex gap-2">
                <button onClick={doTrash} disabled={busy || confirmText.trim().toLowerCase() !== confirmWord.toLowerCase()} className={btn + ' bg-red-600 text-white'}>{busy ? '…' : 'Mettre en corbeille'}</button>
                <button onClick={() => { setConfirmMode(null); setConfirmText(''); }} className={btn + ' bg-black/5 dark:bg-white/10 text-[#171513] dark:text-white'}>Annuler</button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <button onClick={onGrantTokens} className={btn + ' bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40'}><Coins className="w-4 h-4" /> Offrir des jetons</button>
              {(user.role === 'ADMIN' || user.displayRole === 'COFOUNDER' || user.role === 'FOUNDER') ? (
                <button onClick={onRevoke} className={btn + ' bg-red-600 hover:bg-red-700 text-white'}><Trash2 className="w-4 h-4" /> Révoquer les privilèges (statut Citoyen)</button>
              ) : (
                <button onClick={onPromote} className={btn + ' bg-gradient-to-r from-[#D4AF37] to-amber-500 text-stone-950'}><Crown className="w-4 h-4" /> Nommer Cofondateur</button>
              )}
              <button onClick={() => setConfirmMode('suspend')} className={btn + (localStatus === 'ACTIVE' ? ' bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40' : ' bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40')}>
                {localStatus === 'ACTIVE' ? <><UserX className="w-4 h-4" /> Suspendre le compte</> : <><UserCheck className="w-4 h-4" /> Réactiver le compte</>}
              </button>
              {!data?.trash && <button onClick={() => setConfirmMode('trash')} className={btn + ' bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/40'}><Trash2 className="w-4 h-4" /> Mettre en corbeille (suppression)</button>}
            </div>
          )}
        </Section>}
      </div>
    </div>
  );
};
