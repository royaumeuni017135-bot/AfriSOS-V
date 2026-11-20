import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';

/**
 * Faux tableau Fondateur (piège). Tout est inventé et reste dans l'écran : AUCUN appel au serveur, AUCUNE vraie donnée.
 * Il est volontairement lent et capricieux (chargements longs, erreurs réseau, délais dépassés) pour faire perdre du temps.
 */

type TabId = 'apercu' | 'utilisateurs' | 'alertes' | 'finance' | 'export';
const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'apercu', label: 'Aperçu' },
  { id: 'utilisateurs', label: 'Utilisateurs' },
  { id: 'alertes', label: 'Alertes' },
  { id: 'finance', label: 'Finance' },
  { id: 'export', label: 'Export' },
];

// Générateur pseudo-aléatoire stable : les fausses données ne changent pas à chaque affichage
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const rnd = seeded(20251121);
const FAKE_USERS = Array.from({ length: 60 }, (_, i) => {
  const a = String(Math.floor(rnd() * 900) + 100);
  const b = String(Math.floor(rnd() * 900) + 100);
  return {
    id: `u_${i + 1}`,
    pseudo: `Veilleur-${a}-${b}`,
    ville: ['Abidjan', 'Bouaké', 'Yamoussoukro', 'San-Pédro', 'Daloa', 'Korhogo'][Math.floor(rnd() * 6)],
    niveau: Math.floor(rnd() * 9) + 1,
    statut: rnd() > 0.15 ? 'Actif' : 'Suspendu',
  };
});
const FAKE_ALERTS = Array.from({ length: 40 }, (_, i) => ({
  id: `a_${i + 1}`,
  titre: ['Coupure de courant', 'Embouteillage anormal', 'Inondation signalée', 'Arnaque par SMS', 'Accident de la route', 'Rassemblement'][Math.floor(rnd() * 6)],
  zone: ['Cocody', 'Yopougon', 'Plateau', 'Abobo', 'Marcory', 'Treichville'][Math.floor(rnd() * 6)],
  niveau: ['Faible', 'Modéré', 'Élevé'][Math.floor(rnd() * 3)],
}));
const FAKE_PAYMENTS = Array.from({ length: 30 }, (_, i) => ({
  id: `p_${i + 1}`,
  ref: `TX-${Math.floor(rnd() * 900000) + 100000}`,
  montant: (Math.floor(rnd() * 40) + 5) * 500,
  moyen: ['Orange Money', 'MTN MoMo', 'Wave', 'Moov Money'][Math.floor(rnd() * 4)],
}));

const wait = (min: number, max: number) => new Promise<void>((r) => setTimeout(r, min + Math.random() * (max - min)));

const Spinner: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex items-center gap-2 text-xs text-gray-400 py-3">
    <Loader2 className="w-4 h-4 animate-spin" /> {text}
  </div>
);

/** Liste qui se charge lentement : « Charger plus » échoue une fois sur deux après une longue attente. */
function SlowList<T extends { id: string }>({ rows, render, onRowClick }: { rows: T[]; render: (r: T) => React.ReactNode; onRowClick: (r: T) => void }) {
  const [visible, setVisible] = useState(6);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const attempts = useRef(0);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const more = async () => {
    setStatus('loading');
    await wait(3500, 6500);
    if (!alive.current) return;
    attempts.current += 1;
    if (attempts.current % 2 === 1) { setStatus('error'); return; }
    setVisible((v) => Math.min(rows.length, v + 6));
    setStatus('idle');
  };
  return (
    <div className="flex flex-col gap-2">
      {rows.slice(0, visible).map((r) => (
        <button key={r.id} type="button" onClick={() => onRowClick(r)} className="text-left p-3 rounded-xl bg-white/5 border border-white/10 text-xs cursor-pointer">
          {render(r)}
        </button>
      ))}
      {status === 'loading' && <Spinner text="Chargement des données…" />}
      {status === 'error' && <div className="text-xs text-rose-300 py-2">Erreur de connexion au serveur (504). Touche « Charger plus » pour réessayer.</div>}
      {visible < rows.length && status !== 'loading' && (
        <button type="button" onClick={more} className="h-10 rounded-xl border border-[#D4AF37]/40 text-[#D4AF37] text-xs font-bold cursor-pointer">Charger plus</button>
      )}
    </div>
  );
}

export const FounderTrapView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [tab, setTab] = useState<TabId>('apercu');
  const [loadingTab, setLoadingTab] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const [notice, setNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // recherche utilisateurs : indexation « en cours » qui n'avance presque pas
  const [query, setQuery] = useState('');
  const [indexPct, setIndexPct] = useState(12);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!query.trim()) { setSearching(false); return; }
    setSearching(true);
    const t = setTimeout(() => { setSearching(false); setIndexPct((p) => Math.min(31, p + 1)); }, 3500);
    return () => clearTimeout(t);
  }, [query]);

  // export : barre de progression qui monte lentement puis se bloque, puis délai dépassé
  const [exportPct, setExportPct] = useState<number | null>(null);
  const [exportError, setExportError] = useState(false);
  useEffect(() => {
    if (exportPct === null) return;
    const t = setInterval(() => {
      setExportPct((p) => {
        if (p === null) return p;
        if (p >= 96) return p;
        return Math.min(96, p + 1 + Math.floor(Math.random() * 2));
      });
    }, 1100);
    return () => clearInterval(t);
  }, [exportPct === null]);
  useEffect(() => {
    if (exportPct === null || exportPct < 96) return;
    const t = setTimeout(() => { setExportPct(null); setExportError(true); }, 25000);
    return () => clearTimeout(t);
  }, [exportPct]);

  // confirmation d'identité (code) : toujours refusée, après une longue attente
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (codeBusy) return;
    setCodeBusy(true);
    setCodeMsg(null);
    await wait(6000, 9000);
    if (!alive.current) return;
    setCodeBusy(false);
    setCode('');
    setCodeMsg('Code invalide ou expiré. Un nouveau code vient d’être envoyé.');
  };

  const goTab = async (t: TabId) => {
    if (t === tab || loadingTab) return;
    setNotice(null);
    setLoadingTab(true);
    await wait(2500, 5000);
    if (!alive.current) return;
    setTab(t);
    setLoadingTab(false);
  };

  const rowAction = async (what: string) => {
    if (busyAction) return;
    setBusyAction(true);
    setNotice(null);
    await wait(3000, 5500);
    if (!alive.current) return;
    setBusyAction(false);
    setNotice(`${what} : session expirée. Reconnecte-toi pour continuer.`);
  };

  const filteredUsers = useMemo(() => FAKE_USERS, []);

  return (
    <div className="fixed inset-0 z-[500] overflow-y-auto bg-[#0A0D14] text-white">
      <div className="max-w-3xl mx-auto px-4 py-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Retour
          </button>
          <span className="text-[10px] font-mono text-emerald-400">● connecté</span>
        </div>
        <h1 className="text-lg font-extrabold text-[#D4AF37]">Tableau Fondateur</h1>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => goTab(t.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${tab === t.id ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-white/5 text-gray-300 border-white/10'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">{notice}</div>}
        {busyAction && <Spinner text="Traitement en cours…" />}

        {loadingTab ? (
          <Spinner text="Chargement du module…" />
        ) : (
          <>
            {tab === 'apercu' && (
              <div className="grid grid-cols-2 gap-3">
                {[['Utilisateurs', '1 248'], ['Alertes actives', '17'], ['Incidents du jour', '43'], ['Revenus du mois', '412 500 F']].map(([l, v]) => (
                  <div key={l} className="p-4 rounded-2xl bg-white/5 border border-white/10">
                    <div className="text-[11px] text-gray-400">{l}</div>
                    <div className="text-2xl font-extrabold mt-1">{v}</div>
                  </div>
                ))}
                <div className="col-span-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-400">
                  Synchronisation des modules : 3 sur 11 chargés…
                </div>
              </div>
            )}

            {tab === 'utilisateurs' && (
              <div className="flex flex-col gap-3">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rechercher un utilisateur…"
                  className="w-full px-3.5 py-3 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[#D4AF37]"
                />
                {query.trim() ? (
                  searching ? <Spinner text="Recherche en cours…" /> : (
                    <div className="text-xs text-amber-200 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                      Aucun résultat pour l’instant : l’index de recherche est en reconstruction ({indexPct} %).
                    </div>
                  )
                ) : (
                  <SlowList
                    rows={filteredUsers}
                    onRowClick={(u) => rowAction(`Ouverture du profil ${u.pseudo}`)}
                    render={(u) => (
                      <div className="flex items-center justify-between">
                        <div><div className="font-bold">{u.pseudo}</div><div className="text-gray-400">{u.ville} · niveau {u.niveau}</div></div>
                        <span className={u.statut === 'Actif' ? 'text-emerald-400' : 'text-rose-400'}>{u.statut}</span>
                      </div>
                    )}
                  />
                )}
              </div>
            )}

            {tab === 'alertes' && (
              <SlowList
                rows={FAKE_ALERTS}
                onRowClick={(a) => rowAction(`Ouverture de l’alerte « ${a.titre} »`)}
                render={(a) => (
                  <div className="flex items-center justify-between">
                    <div><div className="font-bold">{a.titre}</div><div className="text-gray-400">{a.zone}</div></div>
                    <span className="text-amber-300">{a.niveau}</span>
                  </div>
                )}
              />
            )}

            {tab === 'finance' && (
              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-400">
                  Les détails des paiements demandent une confirmation d’identité.
                </div>
                <SlowList
                  rows={FAKE_PAYMENTS}
                  onRowClick={() => { setCodeMsg(null); setCode(''); setCodeOpen(true); }}
                  render={(p) => (
                    <div className="flex items-center justify-between">
                      <div><div className="font-bold">{p.ref}</div><div className="text-gray-400">{p.moyen}</div></div>
                      <span>{p.montant.toLocaleString('fr-FR')} F</span>
                    </div>
                  )}
                />
              </div>
            )}

            {tab === 'export' && (
              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300">
                  Exporter la base des utilisateurs (CSV). L’opération peut prendre plusieurs minutes.
                </div>
                {exportPct === null ? (
                  <button type="button" onClick={() => { setExportError(false); setExportPct(0); }} className="h-11 rounded-xl bg-[#D4AF37] text-black text-sm font-extrabold cursor-pointer">
                    Lancer l’export
                  </button>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="h-2.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-[#D4AF37] transition-all duration-1000" style={{ width: `${exportPct}%` }} /></div>
                    <div className="text-xs text-gray-400">{exportPct < 96 ? `Préparation du fichier… ${exportPct} %` : 'Finalisation… ne ferme pas cette page.'}</div>
                  </div>
                )}
                {exportError && <div className="text-xs text-rose-300">Délai dépassé (504). Le serveur n’a pas répondu. Relance l’export.</div>}
              </div>
            )}
          </>
        )}
      </div>

      {codeOpen && (
        <div className="fixed inset-0 z-[510] bg-black/70 flex items-center justify-center p-5">
          <form onSubmit={submitCode} className="w-full max-w-sm p-5 rounded-2xl bg-[#14110A] border border-[#D4AF37]/40 flex flex-col gap-3">
            <div className="text-sm font-bold text-[#D4AF37]">Confirmation d’identité</div>
            <div className="text-xs text-gray-300">Entre le code à 6 chiffres envoyé sur ton téléphone.</div>
            <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="000000" className="px-3.5 py-3 rounded-xl bg-white/5 border border-white/10 text-center tracking-[0.4em] text-lg focus:outline-none focus:border-[#D4AF37]" />
            {codeBusy && <Spinner text="Vérification…" />}
            {codeMsg && <div className="text-xs text-rose-300">{codeMsg}</div>}
            <button type="submit" disabled={codeBusy || code.length < 6} className="h-11 rounded-xl bg-[#D4AF37] text-black text-sm font-extrabold disabled:opacity-40 cursor-pointer">Valider</button>
            <button type="button" onClick={() => setCodeOpen(false)} className="text-[11px] text-gray-500 underline self-center cursor-pointer">Annuler</button>
          </form>
        </div>
      )}
    </div>
  );
};
