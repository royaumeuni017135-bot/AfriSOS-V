import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Users, Gift, CheckCircle2, ShieldCheck, Copy, Send, LogOut, Plus, ArrowLeft } from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { FounderModuleGear } from '../founder/FounderModuleGear';
import { TokenTermsNotice } from '../TokenTermsNotice';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { CommunityService, CampaignService, CurrentCampaign } from '../../services/communityService';
import { EmergencyContactRepository } from '../../repositories/EmergencyContactRepository';

interface Props {
  onBack: () => void;
  onNotify?: (msg: string) => void;
}

type SectionId = 'referral' | 'arrival_confirm' | 'neighborhood_groups' | 'transparency_report';

const SECTIONS: Array<{ id: SectionId; title: string; text: string; Icon: React.ElementType }> = [
  { id: 'referral', title: 'Parrainage', text: 'Invite un proche avec ton code personnel.', Icon: Gift },
  { id: 'arrival_confirm', title: 'Je suis bien arrivé', text: 'Préviens un proche en un clic.', Icon: CheckCircle2 },
  { id: 'neighborhood_groups', title: 'Voisinage', text: 'Groupes privés entre voisins.', Icon: Users },
  { id: 'transparency_report', title: 'Transparence & résolus', text: 'Chiffres publics et problèmes résolus.', Icon: ShieldCheck }
];

const card = 'bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-gray-800 rounded-3xl p-4 sm:p-5 shadow-md space-y-3';
const btn = 'px-3 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer disabled:opacity-50';
const input = 'w-full px-3 py-2 rounded-xl border border-[#E5E0D5] dark:border-gray-700 bg-white dark:bg-black/40 text-sm text-[#171513] dark:text-white';

const copyText = async (text: string, notify?: (m: string) => void) => {
  try {
    await navigator.clipboard.writeText(text);
    notify?.('Copié.');
  } catch {
    notify?.(text);
  }
};

const ReferralSection: React.FC<{ notify?: (m: string) => void }> = ({ notify }) => {
  const [info, setInfo] = useState<{ code: string; count: number; reward?: { tokensReferrer: number; tokensReferee: number } } | null>(null);
  const [error, setError] = useState('');
  const [entered, setEntered] = useState('');
  const [busy, setBusy] = useState(false);
  const [campaign, setCampaign] = useState<CurrentCampaign | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    const again = () => { setError(''); setReloadKey((k) => k + 1); };
    window.addEventListener('afrisos:password-step-ok', again);
    return () => window.removeEventListener('afrisos:password-step-ok', again);
  }, []);
  useEffect(() => {
    CommunityService.myReferral().then((r) => { setInfo(r); setError(''); }).catch((e) => setError(e.message));
    CampaignService.current().then((r) => setCampaign(r.campaign)).catch(() => {});
  }, [reloadKey]);
  const redeem = async () => {
    setBusy(true);
    try {
      await CommunityService.redeemReferral(entered);
      notify?.('Code de parrainage enregistré. Merci !');
      setEntered('');
    } catch (e: any) {
      notify?.(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <div className={card}>
        <p className="text-sm font-bold text-[#171513] dark:text-white">Ton code de parrainage</p>
        {info ? (
          <>
            <div className="flex items-center gap-2">
              <span className="font-mono text-lg font-black text-[#8A6A12] dark:text-[#D4AF37] tracking-wider">{info.code}</span>
              <button type="button" className={btn} onClick={() => copyText(info.code, notify)} aria-label="Copier le code">
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-[#57524D] dark:text-slate-400">{info.count} proche(s) ont utilisé ton code.</p>
            {info.reward && (info.reward.tokensReferrer > 0 || info.reward.tokensReferee > 0) && (
              <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">Bonus : tu reçois {info.reward.tokensReferrer} jeton(s) et ton proche {info.reward.tokensReferee} jeton(s), une fois son email vérifié et sa première action faite.</p>
            )}
          </>
        ) : (
          <p className="text-xs text-[#57524D] dark:text-slate-400">{error || 'Chargement…'}</p>
        )}
      </div>
      {campaign && (
        <div className={card}>
          <p className="text-sm font-bold text-[#171513] dark:text-white">🎁 {campaign.name}</p>
          <p className="text-xs text-[#57524D] dark:text-slate-400">{campaign.description}</p>
          <TokenTermsNotice />
          {campaign.started ? (
            <>
              <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">{campaign.myCount} filleul(s) actif(s) · fin le {new Date(campaign.endsAt).toLocaleDateString('fr-FR')}</p>
              <div className="space-y-1.5">
                {campaign.tiers.map((t, i) => {
                  const done = campaign.reached.includes(i);
                  const pct = Math.min(100, Math.round((campaign.myCount / t.target) * 100));
                  return (
                    <div key={i} className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-[#57524D] dark:text-slate-300">
                        <span>{done ? '✅' : '🎯'} {t.target} filleuls actifs</span>
                        <span>+{t.tokens} jetons</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden"><div className="h-1.5 rounded-full bg-[#D4AF37]" style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#57524D] dark:text-slate-400">Un filleul est « actif » quand il a vérifié son email et fait une première action. Les récompenses arrivent automatiquement.</p>
            </>
          ) : (
            <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">Début le {new Date(campaign.startsAt).toLocaleDateString('fr-FR')}. Prépare-toi à inviter tes proches !</p>
          )}
        </div>
      )}
      <div className={card}>
        <p className="text-sm font-bold text-[#171513] dark:text-white">Tu as un code ?</p>
        <div className="flex gap-2">
          <input className={input} value={entered} onChange={(e) => setEntered(e.target.value.toUpperCase())} placeholder="AFRI-XXXXXX" maxLength={11} />
          <button type="button" className={btn} disabled={busy || entered.length < 11} onClick={redeem}>Valider</button>
        </div>
      </div>
    </div>
  );
};

const ArrivalSection: React.FC = () => {
  const contacts = EmergencyContactRepository.getAll().filter((c) => c.phone);
  const [place, setPlace] = useState('');
  const send = (phone: string, name: string) => {
    const digits = phone.replace(/[^\d]/g, '');
    const msg = `Coucou ${name}, je suis bien arrivé${place.trim() ? ` à ${place.trim()}` : ''} ✅ (message envoyé depuis AfriSOS)`;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };
  return (
    <div className={card}>
      <p className="text-sm font-bold text-[#171513] dark:text-white">Préviens un proche</p>
      <input className={input} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Où es-tu ? (facultatif)" maxLength={60} />
      {contacts.length === 0 ? (
        <p className="text-xs text-[#57524D] dark:text-slate-400">Ajoute d'abord un contact de confiance dans ton Profil.</p>
      ) : (
        <ul className="space-y-2">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span className="text-sm text-[#171513] dark:text-white truncate">{c.name}</span>
              <button type="button" className={btn} onClick={() => send(c.phone, c.name)}>
                <Send className="w-3.5 h-3.5 inline mr-1" />WhatsApp
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const GroupChat: React.FC<{ id: string; name: string; isOwner: boolean; onClose: () => void; notify?: (m: string) => void }> = ({ id, name, isOwner, onClose, notify }) => {
  const [messages, setMessages] = useState<Array<{ id: string; pseudo: string; text: string; mine: boolean }>>([]);
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    try {
      const r = await CommunityService.messages(id);
      setMessages(r.messages);
    } catch { /* silencieux : on réessaie au prochain cycle */ }
  }, [id]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);
  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    try {
      await CommunityService.postMessage(id, t);
      load();
    } catch (e: any) {
      setText(t);
      notify?.(e.message);
    }
  };
  return (
    <div className={card}>
      <div className="flex items-center justify-between">
        <button type="button" onClick={onClose} className="text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" />Groupes
        </button>
        <span className="text-sm font-black text-[#171513] dark:text-white truncate">{name}</span>
      </div>
      <div className="max-h-72 overflow-y-auto space-y-2">
        {messages.length === 0 && <p className="text-xs text-[#57524D] dark:text-slate-400">Aucun message pour l'instant.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.mine ? 'ml-auto bg-[#D4AF37]/20 text-[#171513] dark:text-white' : 'bg-[#FAF7F0] dark:bg-white/5 text-[#171513] dark:text-slate-200'}`}>
            {!m.mine && <p className="text-[10px] font-black text-[#8A6A12] dark:text-[#D4AF37]">{m.pseudo}</p>}
            <p className="break-words">{m.text}</p>
            {(!m.mine || isOwner) && (
              <div className="flex gap-3 justify-end mt-1">
                {!m.mine && (
                  <button type="button" className="text-[10px] font-bold text-red-600 cursor-pointer" onClick={() => CommunityService.reportMessage(id, m.id).then(() => { notify?.('Message signalé. Merci.'); load(); }).catch((e) => notify?.(e.message))}>Signaler</button>
                )}
                {isOwner && (
                  <button type="button" className="text-[10px] font-bold text-[#57524D] dark:text-slate-400 cursor-pointer" onClick={() => CommunityService.deleteMessage(id, m.id).then(load).catch((e) => notify?.(e.message))}>Supprimer</button>
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <div className="flex gap-2">
        <input className={input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Ton message…" maxLength={500} />
        <button type="button" className={btn} onClick={send} aria-label="Envoyer"><Send className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
};

const NeighborhoodSection: React.FC<{ notify?: (m: string) => void }> = ({ notify }) => {
  const [groups, setGroups] = useState<Array<{ id: string; name: string; city: string; memberCount: number; joinCode?: string; isOwner: boolean }>>([]);
  const [open, setOpen] = useState<{ id: string; name: string; isOwner: boolean } | null>(null);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [code, setCode] = useState('');
  const load = useCallback(() => {
    CommunityService.groups().then((r) => setGroups(r.groups)).catch((e) => notify?.(e.message));
  }, [notify]);
  useEffect(load, [load]);
  if (open) return <GroupChat id={open.id} name={open.name} isOwner={open.isOwner} onClose={() => { setOpen(null); load(); }} notify={notify} />;
  const run = async (fn: () => Promise<any>, ok: string) => {
    try { await fn(); notify?.(ok); load(); } catch (e: any) { notify?.(e.message); }
  };
  return (
    <div className="space-y-3">
      <div className={card}>
        <p className="text-sm font-bold text-[#171513] dark:text-white">Mes groupes</p>
        {groups.length === 0 && <p className="text-xs text-[#57524D] dark:text-slate-400">Tu n'es dans aucun groupe.</p>}
        {groups.map((g) => (
          <div key={g.id} className="flex items-center justify-between gap-2">
            <button type="button" className="text-left min-w-0 cursor-pointer" onClick={() => setOpen({ id: g.id, name: g.name, isOwner: g.isOwner })}>
              <span className="text-sm font-bold text-[#171513] dark:text-white block truncate">{g.name}</span>
              <span className="text-[11px] text-[#57524D] dark:text-slate-400">{g.city || 'Quartier'} · {g.memberCount} membre(s){g.joinCode ? ` · code ${g.joinCode}` : ''}</span>
            </button>
            <button type="button" aria-label="Quitter" className="p-2 text-red-600 cursor-pointer" onClick={() => run(() => CommunityService.leaveGroup(g.id), 'Tu as quitté le groupe.')}>
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
      <div className={card}>
        <p className="text-sm font-bold text-[#171513] dark:text-white">Rejoindre avec un code</p>
        <div className="flex gap-2">
          <input className={input} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Code à 6 caractères" maxLength={6} />
          <button type="button" className={btn} disabled={code.length !== 6} onClick={() => run(async () => { await CommunityService.joinGroup(code); setCode(''); }, 'Groupe rejoint.')}>Rejoindre</button>
        </div>
      </div>
      <div className={card}>
        <p className="text-sm font-bold text-[#171513] dark:text-white">Créer un groupe</p>
        <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom (ex : Voisins Cocody Riviera 2)" maxLength={40} />
        <input className={input} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ville ou quartier" maxLength={40} />
        <button type="button" className={btn} disabled={name.trim().length < 3} onClick={() => run(async () => { await CommunityService.createGroup(name, city); setName(''); setCity(''); }, 'Groupe créé. Partage ton code.')}>
          <Plus className="w-3.5 h-3.5 inline mr-1" />Créer
        </button>
        <p className="text-[11px] text-[#57524D] dark:text-slate-400">Seuls les membres voient les messages, et seul ton pseudo est montré.</p>
      </div>
    </div>
  );
};

const TransparencySection: React.FC = () => {
  const [data, setData] = useState<Awaited<ReturnType<typeof CommunityService.transparency>> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    CommunityService.transparency().then(setData).catch((e) => setError(e.message));
  }, []);
  if (!data) return <div className={card}><p className="text-xs text-[#57524D] dark:text-slate-400">{error || 'Chargement…'}</p></div>;
  const stat = (label: string, value: number) => (
    <div className="flex-1 min-w-[90px] text-center">
      <p className="text-xl font-black text-[#8A6A12] dark:text-[#D4AF37]">{value}</p>
      <p className="text-[11px] text-[#57524D] dark:text-slate-400">{label}</p>
    </div>
  );
  return (
    <div className="space-y-3">
      <div className={card}>
        <div className="flex flex-wrap gap-2">
          {stat('Signalements', data.totals.incidents)}
          {stat('Problèmes résolus', data.totals.resolved)}
          {stat('Publications', data.totals.publications)}
        </div>
        <p className="text-[11px] text-[#57524D] dark:text-slate-400">Chiffres agrégés et anonymes, mis à jour toutes les 10 minutes.</p>
      </div>
      <div className={card}>
        <p className="text-sm font-bold text-[#171513] dark:text-white">Derniers problèmes résolus</p>
        {data.resolved.length === 0 && <p className="text-xs text-[#57524D] dark:text-slate-400">Aucun pour l'instant.</p>}
        <ul className="space-y-2">
          {data.resolved.map((r) => (
            <li key={r.id} className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm text-[#171513] dark:text-white">{r.title}</p>
                <p className="text-[11px] text-[#57524D] dark:text-slate-400">{[r.zone, r.resolvedAt ? new Date(r.resolvedAt).toLocaleDateString('fr-FR') : ''].filter(Boolean).join(' · ')}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export const CommunityTrustView: React.FC<Props> = ({ onBack, onNotify }) => {
  const { isModuleOperationalForCitizen, isSuperFounder } = useModuleRegistry();
  const [section, setSection] = useState<SectionId | null>(null);
  const available = SECTIONS.filter((s) => isModuleOperationalForCitizen(s.id));

  const body = () => {
    switch (section) {
      case 'referral': return <ReferralSection notify={onNotify} />;
      case 'arrival_confirm': return <ArrivalSection />;
      case 'neighborhood_groups': return <NeighborhoodSection notify={onNotify} />;
      case 'transparency_report': return <TransparencySection />;
      default: return null;
    }
  };
  const current = SECTIONS.find((s) => s.id === section);

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-[#FBF9F4] dark:bg-[#050505] text-[#2B2723] dark:text-slate-200">
      <PageHeader
        title={current ? current.title : 'Communauté de confiance'}
        subtitle={current ? current.text : 'Parrainage, voisinage, transparence'}
        icon={Users}
        onBack={current ? () => setSection(null) : onBack}
        keepBackOnDesktop={Boolean(current)}
        className="mx-0 mt-0 rounded-none mb-0 shrink-0 sticky top-0 z-10"
      />
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
      <div className="max-w-3xl w-full mx-auto p-3.5 sm:p-6 pb-24 space-y-3">
        {current ? (
          body()
        ) : available.length === 0 ? (
          <div className={card}><p className="text-sm text-[#57524D] dark:text-slate-300">Aucun service n'est disponible pour l'instant.</p></div>
        ) : (
          available.map(({ id, title, text, Icon }) => (
            <button key={id} type="button" onClick={() => setSection(id)} className={`${card} w-full text-left flex items-center gap-3 cursor-pointer`}>
              <span className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#8A6A12] dark:text-[#D4AF37] flex items-center justify-center shrink-0"><Icon className="w-5 h-5" /></span>
              <span className="min-w-0">
                <span className="text-sm font-bold text-[#171513] dark:text-white block">{title}</span>
                <span className="text-xs text-[#57524D] dark:text-slate-400 block">{text}</span>
              </span>
            </button>
          ))
        )}
        {isSuperFounder && !current && (
          <p className="text-[11px] text-center text-[#57524D] dark:text-slate-400">Mode Fondateur : tu vois tous les services, même masqués.</p>
        )}
      </div>
      </div>
      {/* Roue Fondateur : activer / masquer chaque service de cette page (invisible pour les citoyens) */}
      <FounderModuleGear
        ids={['referral_share', 'community_trust', 'referral', 'arrival_confirm', 'neighborhood_groups', 'transparency_report', 'campaigns']}
        note="Communauté de confiance : le module parent puis chaque service. Les changements sont les mêmes que dans le Centre de Déploiement."
      />
    </div>
  );
};

export default CommunityTrustView;
