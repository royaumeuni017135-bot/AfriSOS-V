import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, WifiOff, Wifi, Tag, Server, HardDrive } from 'lucide-react';
import { useAppVersion } from '../../hooks/useAppVersion';

/**
 * Contrôles PWA en TEMPS RÉEL (se mettent à jour tout seuls, sans appuyer sur Actualiser) :
 * notifications, hors-ligne, version, serveur, stockage.
 * Lecture seule, sauf le bouton « Protéger mes données » (demande au navigateur de ne pas effacer le stockage).
 */

export type LiveLevel = 'ok' | 'warn' | 'bad';

interface Props {
  /** Liste des problèmes détectés ici, remontée à la page pour la note finale. */
  onProblems: (problems: string[]) => void;
}

const cardCls = (lvl: LiveLevel) =>
  `p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border space-y-2 ${
    lvl === 'ok' ? 'border-emerald-500/40' : lvl === 'warn' ? 'border-amber-500/50' : 'border-red-500/60'
  }`;
const badge = (lvl: LiveLevel, text: string) => (
  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
    lvl === 'ok' ? 'bg-emerald-500/20 text-emerald-400 light:text-emerald-700' : lvl === 'warn' ? 'bg-amber-500/20 text-amber-400 light:text-amber-700' : 'bg-red-500/20 text-red-400 light:text-red-700'
  }`}>{text}</span>
);
const Why: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[10px] text-[#D4AF37]/80 italic leading-relaxed">À quoi ça sert : {children}</p>
);
const Title: React.FC<{ icon: React.ElementType; text: string; right: React.ReactNode }> = ({ icon: Icon, text, right }) => (
  <div className="flex items-center justify-between font-bold">
    <span className="flex items-center gap-2 text-[#171513] dark:text-white font-serif uppercase tracking-wider text-xs">
      <Icon className="w-4 h-4 text-[#D4AF37]" /><span>{text}</span>
    </span>
    {right}
  </div>
);
const box = 'text-[11px] text-gray-300 light:text-[#57524D] space-y-1 bg-black/50 light:bg-[#FAF7F0] p-2 rounded-xl';

const fmtMB = (n: number) => `${(n / (1024 * 1024)).toFixed(1)} Mo`;

export const PwaLiveChecks: React.FC<Props> = ({ onProblems }) => {
  const { displayVersion, buildTime } = useAppVersion();

  // Notifications
  const [notifPerm, setNotifPerm] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const [pushSub, setPushSub] = useState<'unknown' | 'yes' | 'no' | 'unsupported'>('unknown');

  // Réseau + cache
  const [online, setOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [cacheNames, setCacheNames] = useState<number | null>(null);
  const [cacheEntries, setCacheEntries] = useState<number | null>(null);
  const [shellCached, setShellCached] = useState<boolean | null>(null);

  // Version / mise à jour
  const [updateWaiting, setUpdateWaiting] = useState(false);
  const [serverVersion, setServerVersion] = useState<string | null>(null);

  // Serveur
  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastCheck, setLastCheck] = useState<string>('');

  // Stockage
  const [usage, setUsage] = useState<number | null>(null);
  const [quota, setQuota] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [persistMsg, setPersistMsg] = useState('');

  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // --- Événements immédiats : réseau et permission de notification ---
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    let permStatus: PermissionStatus | null = null;
    const onPerm = () => { if (typeof Notification !== 'undefined') setNotifPerm(Notification.permission); };
    try {
      (navigator as any).permissions?.query({ name: 'notifications' }).then((p: PermissionStatus) => {
        permStatus = p; p.addEventListener('change', onPerm);
      }).catch(() => {});
    } catch { /* non supporté */ }
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      permStatus?.removeEventListener('change', onPerm);
    };
  }, []);

  // --- Lectures périodiques (toutes les 5 s) : push, cache, mise à jour, stockage ---
  const refreshLocal = useCallback(async () => {
    try {
      if (typeof Notification !== 'undefined') setNotifPerm(Notification.permission);
      // Inscription push
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        if (alive.current) setPushSub('unsupported');
      } else {
        const reg = await Promise.race([
          navigator.serviceWorker.getRegistration(),
          new Promise<undefined>((r) => setTimeout(() => r(undefined), 2500)),
        ]);
        if (reg) {
          const sub = await reg.pushManager.getSubscription();
          if (alive.current) { setPushSub(sub ? 'yes' : 'no'); setUpdateWaiting(Boolean(reg.waiting)); }
        } else if (alive.current) setPushSub('no');
      }
      // Cache
      if ('caches' in window) {
        const names = await caches.keys();
        let total = 0;
        for (const n of names) { try { total += (await (await caches.open(n)).keys()).length; } catch { /* ignore */ } }
        let shell = false;
        try { shell = Boolean(await caches.match('/')) || Boolean(await caches.match('/index.html')); } catch { /* ignore */ }
        if (alive.current) { setCacheNames(names.length); setCacheEntries(total); setShellCached(shell); }
      } else if (alive.current) { setCacheNames(null); setCacheEntries(null); setShellCached(null); }
      // Stockage
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate();
        if (alive.current) { setUsage(e.usage ?? null); setQuota(e.quota ?? null); }
      }
      if (navigator.storage?.persisted) {
        const p = await navigator.storage.persisted();
        if (alive.current) setPersisted(p);
      }
    } catch { /* silencieux : la carte affichera « inconnu » */ }
  }, []);

  useEffect(() => {
    refreshLocal();
    const t = setInterval(refreshLocal, 5000);
    return () => clearInterval(t);
  }, [refreshLocal]);

  // --- Serveur : ping toutes les 10 s ---
  const pingServer = useCallback(async () => {
    const t0 = performance.now();
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch('/api/health', { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(to);
      const ms = Math.round(performance.now() - t0);
      let v: string | null = null;
      try { const j = await res.json(); v = typeof j?.version === 'string' ? j.version : null; } catch { /* ignore */ }
      if (!alive.current) return;
      setServerOk(res.ok); setLatencyMs(ms); setServerVersion(v);
    } catch {
      if (!alive.current) return;
      setServerOk(false); setLatencyMs(null);
    }
    if (alive.current) setLastCheck(new Date().toLocaleTimeString('fr-FR'));
  }, []);

  useEffect(() => {
    pingServer();
    const t = setInterval(pingServer, 10000);
    const onOn = () => pingServer();
    window.addEventListener('online', onOn);
    return () => { clearInterval(t); window.removeEventListener('online', onOn); };
  }, [pingServer]);

  const askPersist = async () => {
    try {
      const ok = await navigator.storage.persist();
      setPersisted(ok);
      setPersistMsg(ok ? 'Protection accordée.' : 'Le navigateur a refusé (il l’accorde surtout aux applications installées).');
    } catch { setPersistMsg('Non disponible sur ce navigateur.'); }
  };

  // --- Niveaux ---
  const notifLvl: LiveLevel = notifPerm === 'granted' && pushSub === 'yes' ? 'ok' : notifPerm === 'denied' || notifPerm === 'unsupported' || pushSub === 'unsupported' ? 'bad' : 'warn';
  const netLvl: LiveLevel = !online ? 'warn' : shellCached === false || cacheEntries === 0 ? 'warn' : 'ok';
  const verLvl: LiveLevel = updateWaiting ? 'warn' : 'ok';
  const srvLvl: LiveLevel = serverOk === null ? 'warn' : !serverOk ? 'bad' : (latencyMs ?? 0) > 2500 ? 'warn' : 'ok';
  const pct = usage !== null && quota ? Math.round((usage / quota) * 100) : null;
  const stoLvl: LiveLevel = pct !== null && pct > 80 ? 'bad' : persisted === false ? 'warn' : 'ok';

  useEffect(() => {
    const p: string[] = [];
    if (notifPerm === 'denied') p.push('Les notifications sont bloquées sur cet appareil.');
    else if (notifPerm === 'default') p.push('Les notifications ne sont pas encore autorisées.');
    else if (notifPerm === 'granted' && pushSub === 'no') p.push('Notifications autorisées, mais l’appareil n’est pas inscrit aux alertes push.');
    if (!online) p.push('Pas de réseau en ce moment.');
    if (online && shellCached === false) p.push('L’application n’est pas encore prête pour le mode hors-ligne.');
    if (updateWaiting) p.push('Une mise à jour est prête : ferme puis rouvre l’application.');
    if (serverOk === false) p.push('Le serveur ne répond pas.');
    else if (serverOk && (latencyMs ?? 0) > 2500) p.push('Le serveur répond lentement.');
    if (pct !== null && pct > 80) p.push('Le stockage de l’appareil est presque plein pour AfriSOS.');
    if (persisted === false) p.push('Le navigateur peut effacer les données de l’application.');
    onProblems(p);
  }, [notifPerm, pushSub, online, shellCached, updateWaiting, serverOk, latencyMs, pct, persisted, onProblems]);

  const versionDiffers = serverVersion && serverVersion !== displayVersion.replace(/^v/, '');

  return (
    <>
      {/* A. NOTIFICATIONS */}
      <div className={cardCls(notifLvl)}>
        <Title icon={Bell} text="Notifications (temps réel)" right={badge(notifLvl, notifLvl === 'ok' ? '🟢 PRÊT' : notifLvl === 'bad' ? '🔴 BLOQUÉ' : '🟠 À FAIRE')} />
        <div className={box}>
          <p>• Autorisation : <strong>{notifPerm === 'granted' ? 'accordée' : notifPerm === 'denied' ? 'refusée' : notifPerm === 'default' ? 'pas encore demandée' : 'non supportée'}</strong></p>
          <p>• Appareil inscrit aux alertes : <strong>{pushSub === 'yes' ? 'oui' : pushSub === 'no' ? 'non' : pushSub === 'unsupported' ? 'non supporté' : '…'}</strong></p>
        </div>
        <Why>savoir si ce téléphone peut recevoir les alertes et les SOS même quand l’application est fermée.</Why>
      </div>

      {/* B. HORS-LIGNE */}
      <div className={cardCls(netLvl)}>
        <Title icon={online ? Wifi : WifiOff} text="Réseau & hors-ligne (temps réel)" right={badge(netLvl, !online ? '🟠 HORS LIGNE' : netLvl === 'ok' ? '🟢 PRÊT' : '🟠 CACHE VIDE')} />
        <div className={box}>
          <p>• Réseau : <strong>{online ? 'connecté' : 'coupé'}</strong></p>
          <p>• Caches : <strong>{cacheNames ?? 'n/a'}</strong> • Fichiers gardés : <strong>{cacheEntries ?? 'n/a'}</strong></p>
          <p>• Page d’accueil disponible sans réseau : <strong>{shellCached === null ? 'inconnu' : shellCached ? 'oui' : 'non'}</strong></p>
        </div>
        <Why>vérifier que l’application s’ouvre quand le réseau est mauvais ou coupé, ce qui arrive souvent en zone difficile.</Why>
      </div>

      {/* C. VERSION */}
      <div className={cardCls(verLvl)}>
        <Title icon={Tag} text="Version & mise à jour (temps réel)" right={badge(verLvl, updateWaiting ? '🟠 MISE À JOUR PRÊTE' : '🟢 À JOUR')} />
        <div className={box}>
          <p>• Version affichée : <strong>{displayVersion}</strong></p>
          <p>• Construite le : <strong>{buildTime || 'n/a'}</strong></p>
          <p>• Version du serveur : <strong>{serverVersion ?? 'n/a'}</strong>{versionDiffers ? ' (différente : normal, ce sont deux numéros distincts)' : ''}</p>
          <p>• Mise à jour en attente : <strong>{updateWaiting ? 'oui, rouvre l’application' : 'non'}</strong></p>
        </div>
        <Why>savoir quelle version tourne vraiment sur ce téléphone et si une nouvelle attend d’être activée.</Why>
      </div>

      {/* D. SERVEUR */}
      <div className={cardCls(srvLvl)}>
        <Title icon={Server} text="Serveur AfriSOS (temps réel)" right={badge(srvLvl, serverOk === null ? '… TEST' : serverOk ? (srvLvl === 'ok' ? '🟢 RÉPOND' : '🟠 LENT') : '🔴 NE RÉPOND PAS')} />
        <div className={box}>
          <p>• État : <strong>{serverOk === null ? 'test en cours' : serverOk ? 'répond' : 'injoignable'}</strong></p>
          <p>• Temps de réponse : <strong>{latencyMs !== null ? `${latencyMs} ms` : 'n/a'}</strong></p>
          <p>• Dernier test : <strong>{lastCheck || '…'}</strong> (refait toutes les 10 s)</p>
        </div>
        <Why>voir tout de suite si un problème vient du serveur ou seulement de ton téléphone.</Why>
      </div>

      {/* E. STOCKAGE */}
      <div className={cardCls(stoLvl)}>
        <Title icon={HardDrive} text="Stockage de l’appareil (temps réel)" right={badge(stoLvl, stoLvl === 'ok' ? '🟢 OK' : stoLvl === 'warn' ? '🟠 NON PROTÉGÉ' : '🔴 PRESQUE PLEIN')} />
        <div className={box}>
          <p>• Utilisé par AfriSOS : <strong>{usage !== null ? fmtMB(usage) : 'n/a'}</strong>{pct !== null ? ` (${pct} % de la place permise : ${quota ? fmtMB(quota) : ''})` : ''}</p>
          <p>• Données protégées contre l’effacement : <strong>{persisted === null ? 'inconnu' : persisted ? 'oui' : 'non'}</strong></p>
        </div>
        {persisted === false && (
          <button onClick={askPersist} className="w-full py-2 rounded-xl bg-[#D4AF37] text-black font-black text-[11px]">Protéger mes données</button>
        )}
        {persistMsg && <p className="text-[10px] text-[#D4AF37]">{persistMsg}</p>}
        <Why>éviter que le téléphone efface en silence les données de l’application (brouillons, cache hors-ligne) quand il manque de place.</Why>
      </div>
    </>
  );
};
