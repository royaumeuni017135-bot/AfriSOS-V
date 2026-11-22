import React, { useCallback, useEffect, useState } from 'react';
import { InfoBubble } from '../ui/InfoBubble';
import { Briefcase, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { auth } from '../../config/firebase';
import { DOSSIER_DOCS, ID_TYPES, LEGAL_FORMS, TIER_LABELS, type DossierTier } from '../../shared/partnerDossier';
import { PARTNER_CATEGORY_LABELS, PARTNER_PLAN_IDS, type PartnerPlansConfig } from '../../shared/partnerPlans';

async function api(path: string, init?: { method?: string; body?: any }): Promise<any> {
  const token = await (auth.currentUser as any)?.getIdToken?.();
  if (!token) return { success: false, error: 'Non connecté.' };
  const res = await fetch(path, {
    method: init?.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.error) data.error = 'Erreur serveur.';
  return data;
}

const box = 'rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] p-4';
const field =
  'w-full px-2.5 py-2 rounded-lg bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]';
const gold = 'px-3 py-2 rounded-lg bg-[#D4AF37] text-black text-[11px] font-extrabold disabled:opacity-50 cursor-pointer';

const TIER_STYLE: Record<DossierTier, string> = {
  OR: 'bg-[#D4AF37] text-black',
  ARGENT: 'bg-slate-300 text-black',
  BRONZE: 'bg-orange-700 text-white',
  INCOMPLETE: 'bg-red-500/20 text-red-400 border border-red-500/40',
};

const OFFICIAL_SITES: Array<{ label: string; url: string; hint: string }> = [
  { label: 'CEPICI (registre, RCCM)', url: 'https://www.cepici.gouv.ci', hint: "Cherchez la rubrique RCCM / « vérifier une entreprise » ou le contact du guichet." },
  { label: 'Impôts (DGI)', url: 'https://www.e-impots.gouv.ci', hint: 'Vérifier le NCC / l\'attestation de régularité fiscale.' },
  { label: 'Service public CI', url: 'https://www.servicepublic.gouv.ci', hint: "Fiches officielles : extrait RCCM, casier judiciaire, démarches." },
];

const VerifyGuide: React.FC<{ a: any }> = ({ a }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt(label, value);
    }
  };
  const items: Array<[string, string]> = [
    ['N° RCCM', a.rccmNumber || ''],
    ['NCC', a.nccNumber || ''],
    ['Nom responsable', a.fullName || ''],
    ['Nom activité', a.businessName || ''],
    ['Téléphone', a.phone || ''],
  ];
  return (
    <div data-testid="partner-verify-guide">
      <InfoBubble label="🔎 Comment vérifier ce RCCM ?" title="Vérifier un RCCM" long testId="rccm-help">
          <ol className="list-decimal pl-4 space-y-1">
            <li><b>Extrait récent</b> : ouvrez « Voir : Extrait RCCM ». Il doit avoir moins de 3 mois, un cachet et une signature du greffe / CEPICI. Photo floue ou numéro seul : refusez.</li>
            <li><b>Confirmer auprès du greffe / CEPICI</b> : donnez le n° RCCM et le nom (boutons « Copier » ci-dessous) par guichet, e-mail ou téléphone. Un vrai RCCM est retrouvé tout de suite.</li>
            <li><b>Recouper avec l'impôt</b> : le NCC / DFE doit exister et porter le même nom (site des impôts).</li>
            <li><b>Recouper les noms</b> : extrait RCCM, pièce d'identité et nom de l'activité doivent être identiques.</li>
            <li><b>Appeler le numéro</b> du candidat et vérifier le lieu (photo de façade, position GPS).</li>
            <li><b>Coche « RCCM vérifié »</b> seulement quand le greffe ou CEPICI a confirmé. Le contrôle de format est juste un signal, il ne prouve rien.</li>
          </ol>
          <div className="flex flex-wrap gap-1.5">
            {items.filter(([, v]) => v).map(([label, v]) => (
              <button key={label} type="button" onClick={() => copy(label, v)} className="px-2 py-1 rounded-md bg-white/5 light:bg-black/5 border border-[#181818] light:border-[#D8D0C2] text-[10px] font-bold cursor-pointer">
                {copied === label ? '✔ Copié' : `Copier : ${label}`}
              </button>
            ))}
          </div>
          <div className="space-y-1">
            {OFFICIAL_SITES.map(site => (
              <div key={site.url} className="flex items-center justify-between gap-2">
                <span className="min-w-0 text-[10px] text-[#B8B3A5] light:text-[#756F66]">{site.hint}</span>
                <a href={site.url} target="_blank" rel="noopener noreferrer" className="shrink-0 px-2 py-1 rounded-md bg-[#D4AF37] text-black text-[10px] font-extrabold">
                  Ouvrir {site.label}
                </a>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Les sites officiels ouvrent dans un nouvel onglet : ils refusent en général d'être affichés dans une autre application.</p>
      </InfoBubble>
    </div>
  );
};

const DossierDetails: React.FC<{ a: any; viewDoc: (k: string) => void; onSaveMarks: (m: any) => void }> = ({ a, viewDoc, onSaveMarks }) => {
  const [open, setOpen] = useState(false);
  const d = a.dossier;
  const v = a.verification || {};
  const [notes, setNotes] = useState<string>(v.notes || '');
  if (!d) return <p className="text-[11px] break-words">{a.description}</p>;
  const docs: Record<string, string> = a.docs || { id_front: a.idDocKey, selfie: a.selfieKey, activity_proof: a.proofKey };
  const mapUrl = typeof a.lat === 'number' && typeof a.lng === 'number' ? `https://www.google.com/maps?q=${a.lat},${a.lng}` : null;
  const row = (k: string, val: any) => (val ? <p className="text-[11px] break-words"><span className="text-[#B8B3A5] light:text-[#756F66]">{k} : </span>{String(val)}</p> : null);
  const mark = (key: 'identity' | 'rccm' | 'location', label: string) => (
    <label className="flex items-center gap-2 text-[11px]">
      <input type="checkbox" checked={v[key] === true} onChange={e => onSaveMarks({ identity: v.identity === true, rccm: v.rccm === true, location: v.location === true, notes, [key]: e.target.checked })} />
      {label}
    </label>
  );
  return (
    <div className="space-y-2" data-testid="partner-dossier">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${TIER_STYLE[d.tier as DossierTier]}`}>{TIER_LABELS[d.tier as DossierTier]}</span>
        <span className="text-[11px] font-bold">{d.score}/100</span>
        {v.identity && <span className="text-[10px] text-green-400">✔ identité vérifiée</span>}
        {v.rccm && <span className="text-[10px] text-green-400">✔ RCCM vérifié</span>}
        {v.location && <span className="text-[10px] text-green-400">✔ lieu vérifié</span>}
      </div>
      {(d.flags || []).length > 0 && (
        <ul className="p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300 space-y-0.5">
          {d.flags.map((f: string) => (
            <li key={f}>⚠ {f}</li>
          ))}
        </ul>
      )}
      <p className="text-[11px] break-words">{a.description}</p>
      {mapUrl && (
        <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-[11px] font-bold text-[#D4AF37] underline">
          📍 Voir la position GPS sur la carte{a.gpsAccuracy ? ` (±${a.gpsAccuracy} m)` : ''}
        </a>
      )}
      <div className="flex flex-wrap gap-1.5">
        {DOSSIER_DOCS.filter(def => docs[def.id]).map(def => (
          <button key={def.id} type="button" onClick={() => viewDoc(docs[def.id])} className="px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#D4AF37] text-[11px] font-bold cursor-pointer">
            Voir : {def.label}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setOpen(o => !o)} className="text-[11px] font-bold underline cursor-pointer">
        {open ? 'Masquer le dossier complet' : 'Afficher le dossier complet'}
      </button>
      {open && (
        <div className="space-y-1 p-2 rounded-lg bg-white/5 light:bg-black/5">
          {row('Type', a.providerType === 'COMPANY' ? 'Entreprise' : 'Indépendant')}
          {row('Forme', LEGAL_FORMS.find(l => l.id === a.legalForm)?.label)}
          {row('Responsable', a.fullName)}
          {row('Naissance / nationalité', [a.birthDate, a.nationality].filter(Boolean).join(' · '))}
          {row('Pièce', `${ID_TYPES.find(t => t.id === a.idType)?.label || a.idType || ''} n° ${a.idNumber || ''}${a.idExpiry ? ` (exp. ${a.idExpiry})` : ''}`)}
          {row('Domicile', a.homeAddress)}
          {row('RCCM', a.rccmNumber ? `${a.rccmNumber}${a.rccmDate ? ` (immatriculé le ${a.rccmDate})` : ''}` : a.hasRccm ? 'annoncé, numéro manquant' : 'pas de RCCM')}
          {row('NCC / DFE', a.nccNumber)}
          {row('WhatsApp', a.whatsapp)}
          {row('E-mail pro', a.proEmail)}
          {row('Urgence', [a.emergencyName, a.emergencyPhone].filter(Boolean).join(' · '))}
          {row('Lieu', `${a.locationType === 'MOBILE' ? 'Se déplace' : a.locationType === 'BOTH' ? 'Fixe + déplacements' : 'Lieu fixe'} · ${[a.address, a.zone, a.commune, a.city].filter(Boolean).join(', ')}`)}
          {row('Repère', a.landmark)}
          {row('Rayon / horaires', [a.radiusKm ? `${a.radiusKm} km` : '', a.available247 ? '24h/24' : a.hours].filter(Boolean).join(' · '))}
          {row('Équipe / matériel', [a.teamSize ? `${a.teamSize} pers.` : '', a.equipment].filter(Boolean).join(' · '))}
          {row('Tarifs', a.priceInfo)}
          {row('Diplômes', a.certifications)}
          {row('Langues', (a.languages || []).join(', '))}
          {row('Paiements', (a.payments || []).join(', '))}
          {row('Réseaux', a.social)}
          {(a.references || []).map((r: any, i: number) => row(`Référence ${i + 1}`, `${r.name} · ${r.phone}${r.relation ? ` · ${r.relation}` : ''}`))}
          <p className="text-[10px] font-mono uppercase pt-1 text-[#B8B3A5]">Checklist</p>
          {d.checklist.map((c: any) => (
            <p key={c.id} className={`text-[11px] ${c.ok ? 'text-green-400' : c.required ? 'text-red-400' : 'text-[#B8B3A5]'}`}>
              {c.ok ? '✔' : c.required ? '✖ (obligatoire)' : '○'} {c.label}
            </p>
          ))}
        </div>
      )}
      <VerifyGuide a={a} />
      <div className="p-2 rounded-lg border border-[#181818] light:border-[#D8D0C2] space-y-1">
        <p className="text-[10px] font-mono uppercase text-[#B8B3A5]">Mes contrôles (manuels)</p>
        {mark('identity', "J'ai comparé la pièce, le selfie et le nom")}
        {mark('rccm', "J'ai vérifié le RCCM auprès du greffe / CEPICI")}
        {mark('location', "J'ai confirmé le lieu (GPS, photo, appel)")}
        <input className={field} placeholder="Note interne (facultatif)" value={notes} maxLength={400} onChange={e => setNotes(e.target.value)} onBlur={() => notes !== (v.notes || '') && onSaveMarks({ identity: v.identity === true, rccm: v.rccm === true, location: v.location === true, notes })} />
      </div>
    </div>
  );
};

/** Nombre de candidatures en attente (mis à jour toutes les 20 s) pour le compteur de l'onglet. */
export function usePendingPartnerApplications(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api('/api/admin/partner/applications?status=PENDING')
        .then(d => alive && d?.success && setN((d.applications || []).length))
        .catch(() => {});
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return n;
}

export const PartnerApplicationsCenter: React.FC = () => {
  const [status, setStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [config, setConfig] = useState<PartnerPlansConfig | null>(null);
  const [savingPlans, setSavingPlans] = useState(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  const [editHours, setEditHours] = useState<number | null>(null);
  const [idProtection, setIdProtection] = useState<{ running: boolean; text: string }>({ running: false, text: '' });

  // Bouton manuel « Protection des identités » : lance puis vérifie les deux rattrapages et affiche le résultat
  const runIdProtection = async () => {
    if (idProtection.running) return;
    setIdProtection({ running: true, text: 'En cours…' });
    try {
      let accounts = 0;
      for (let i = 0; i < 25; i++) {
        const idToken = await auth?.currentUser?.getIdToken();
        if (!idToken) throw new Error('Connexion requise.');
        const r = await fetch('/api/founder/backfill-public-ids', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } });
        const d = await r.json();
        if (!r.ok) throw new Error(d?.error || 'Étape comptes impossible.');
        accounts += d.done || 0;
        setIdProtection({ running: true, text: `Comptes : ${accounts} traités…` });
        if (d.finished) break;
      }
      let contents = 0;
      let cursors: Record<string, string> = {};
      let finished = false;
      for (let i = 0; i < 60 && !finished; i++) {
        const idToken = await auth?.currentUser?.getIdToken();
        if (!idToken) throw new Error('Connexion requise.');
        const r = await fetch('/api/founder/backfill-author-public-ids', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ cursors })
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d?.error || 'Étape contenus impossible.');
        contents += d.updated || 0;
        cursors = d.cursors || cursors;
        finished = Boolean(d.finished);
        setIdProtection({ running: true, text: `Contenus : ${contents} mis à jour…` });
      }
      if (finished) {
        try { localStorage.setItem('afrisos_public_id_backfill_v1', 'done'); localStorage.setItem('afrisos_author_public_id_backfill_v1', 'done'); } catch {}
      }
      setIdProtection({ running: false, text: finished ? `✅ Terminé : ${accounts} comptes et ${contents} contenus mis à jour. Tu peux relancer sans risque.` : `⏳ Pas fini (${contents} contenus). Appuie encore sur le bouton.` });
    } catch (e: any) {
      setIdProtection({ running: false, text: `❌ ${e?.message || 'Erreur'}. Réessaie.` });
    }
  };

  // Confidentialité : nettoyage unique des numéros de téléphone restés dans les fiches partenaires publiques.
  // Ne supprime AUCUN partenaire : le numéro est seulement déplacé dans la partie privée de la fiche.
  // Silencieux, sans danger si relancé ; une seule fois par appareil.
  useEffect(() => {
    const FLAG = 'afrisos_partner_contact_migration_v1';
    try {
      if (localStorage.getItem(FLAG) === 'done') return;
    } catch {}
    (async () => {
      try {
        const idToken = await auth?.currentUser?.getIdToken();
        if (!idToken) return;
        const res = await fetch('/api/founder/migrate-partners-contact', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` }
        });
        if (res.ok) {
          try { localStorage.setItem(FLAG, 'done'); } catch {}
        }
      } catch {
        // Réessayé à la prochaine ouverture
      }
    })();
  }, []);

  // Protection des identités : donne un identifiant public aléatoire aux comptes existants (ne modifie aucun contenu).
  // Silencieux, sans danger si relancé ; marqué « fait » seulement quand tous les comptes sont traités.
  useEffect(() => {
    const FLAG = 'afrisos_public_id_backfill_v1';
    try {
      if (localStorage.getItem(FLAG) === 'done') return;
    } catch {}
    (async () => {
      try {
        for (let i = 0; i < 25; i++) {
          const idToken = await auth?.currentUser?.getIdToken();
          if (!idToken) return;
          const res = await fetch('/api/founder/backfill-public-ids', {
            method: 'POST',
            headers: { Authorization: `Bearer ${idToken}` }
          });
          if (!res.ok) return;
          const data = await res.json();
          if (data?.finished) {
            try { localStorage.setItem(FLAG, 'done'); } catch {}
            return;
          }
        }
      } catch {
        // Réessayé à la prochaine ouverture
      }
    })();
  }, []);

  // Protection des identités (suite) : ajoute l'identifiant public aux anciens contenus. N'enlève rien ; reprise automatique.
  useEffect(() => {
    const FLAG = 'afrisos_author_public_id_backfill_v1';
    try {
      if (localStorage.getItem(FLAG) === 'done') return;
    } catch {}
    (async () => {
      try {
        let cursors: Record<string, string> = {};
        for (let i = 0; i < 60; i++) {
          const idToken = await auth?.currentUser?.getIdToken();
          if (!idToken) return;
          const res = await fetch('/api/founder/backfill-author-public-ids', {
            method: 'POST',
            headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ cursors })
          });
          if (!res.ok) return;
          const data = await res.json();
          if (data?.finished) {
            try { localStorage.setItem(FLAG, 'done'); } catch {}
            return;
          }
          cursors = data?.cursors || cursors;
        }
      } catch {
        // Réessayé à la prochaine ouverture
      }
    })();
  }, []);

  useEffect(() => {
    api('/api/admin/partner/settings').then((d: any) => d?.success && setEditHours(d.editWindowHours)).catch(() => {});
  }, []);
  const saveEditHours = async (h: number) => {
    const d: any = await api('/api/admin/partner/settings', { method: 'POST', body: { editWindowHours: h } });
    if (d.success) {
      setEditHours(d.editWindowHours);
      setMsg(h === 0 ? 'Modification du dossier désactivée.' : `Les candidats peuvent modifier leur dossier pendant ${h} h.`);
    } else setMsg(d.error || 'Enregistrement impossible.');
  };
  const [tierFilter, setTierFilter] = useState<'ALL' | DossierTier>('ALL');
  const [live, setLive] = useState<string | null>(null);

  const loadApps = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const d = await api(`/api/admin/partner/applications?status=${status}`);
    if (d.success) {
      setApps(d.applications || []);
      setLive(new Date().toLocaleTimeString('fr-FR'));
    } else setMsg(d.error || 'Chargement impossible.');
    setLoading(false);
  }, [status]);

  useEffect(() => {
    loadApps();
    // Mise à jour automatique : les nouveaux dossiers apparaissent sans recharger la page.
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') loadApps(true);
    }, 15000);
    return () => clearInterval(t);
  }, [loadApps]);

  useEffect(() => {
    api('/api/admin/partner/applications?status=PENDING').then(d => {
      if (d.success) setPendingCount((d.applications || []).length);
    });
  }, [apps.length, status]);

  useEffect(() => {
    api('/api/admin/partner/plans').then(d => {
      if (d.success) setConfig(d.config);
    });
  }, []);

  const viewDoc = async (key: string) => {
    const d = await api(`/api/admin/verification/signed-url?key=${encodeURIComponent(key)}`);
    if (d.success && d.signedUrl) window.open(d.signedUrl, '_blank', 'noopener,noreferrer');
    else setMsg(d.error || 'Document indisponible.');
  };

  const saveMarks = async (uid: string, marks: { identity: boolean; rccm: boolean; location: boolean; notes?: string }) => {
    const d = await api('/api/admin/partner/verify', { method: 'POST', body: { applicantUid: uid, marks } });
    setMsg(d.success ? 'Vérification enregistrée.' : d.error || 'Enregistrement impossible.');
    await loadApps(true);
  };

  const review = async (uid: string, decision: 'APPROVED' | 'REJECTED') => {
    let reason = '';
    if (decision === 'REJECTED') {
      reason = (window.prompt('Motif du refus (visible par le candidat) :') || '').trim();
      if (reason.length < 3) return;
    } else {
      const cur = apps.find(x => x.uid === uid);
      const miss: string[] = cur?.dossier?.missingRequired || [];
      const warn = miss.length ? `\n\nATTENTION, dossier incomplet : ${miss.join(', ')}.` : '';
      if (!window.confirm(`Valider ce prestataire ? Son espace sera ouvert tout de suite.${warn}`)) return;
    }
    setBusy(uid);
    const d = await api('/api/admin/partner/review', { method: 'POST', body: { applicantUid: uid, decision, reason } });
    setMsg(d.success ? (decision === 'APPROVED' ? 'Prestataire validé.' : 'Candidature refusée.') : d.error || 'Action impossible.');
    await loadApps();
    setBusy(null);
  };

  const updatePlan = (id: string, key: string, value: any) =>
    setConfig(c => (c ? { ...c, plans: { ...c.plans, [id]: { ...(c.plans as any)[id], [key]: value } } } : c));

  const savePlans = async () => {
    if (!config) return;
    setSavingPlans(true);
    const d = await api('/api/admin/partner/plans', { method: 'POST', body: { config } });
    if (d.success) {
      setConfig(d.config);
      setMsg('Offres enregistrées.');
    } else setMsg(d.error || 'Enregistrement impossible.');
    setSavingPlans(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
          <Briefcase className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-extrabold text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-2">
            Prestataires : candidatures, comptes, commissions & offres
            {pendingCount !== null && pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-black">{pendingCount} à examiner</span>
            )}
          </h3>
          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Valider les candidatures et régler les 3 offres d'abonnement.</p>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs">{msg}</div>}

      <div className={`${box} space-y-1.5`} data-testid="public-id-protection">
        <p className="text-[11px] font-extrabold text-[#D4AF37]">🔐 Protection des identités des auteurs</p>
        <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Donne un identifiant aléatoire aux comptes et aux anciens contenus. Ne supprime rien. Sans danger si tu le relances.</p>
        <button
          type="button"
          onClick={runIdProtection}
          disabled={idProtection.running}
          className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-[#D4AF37] text-black cursor-pointer disabled:opacity-50"
        >
          {idProtection.running ? 'En cours…' : 'Lancer / vérifier le rattrapage'}
        </button>
        {idProtection.text && <p className="text-[11px] font-bold">{idProtection.text}</p>}
      </div>

      <div className="flex gap-1.5">
        {(['PENDING', 'APPROVED', 'REJECTED'] as const).map(s => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${status === s ? 'bg-[#D4AF37] text-black' : 'bg-white/5 light:bg-black/5 text-[#B8B3A5]'}`}
          >
            {s === 'PENDING' ? 'À examiner' : s === 'APPROVED' ? 'Validées' : 'Refusées'}
          </button>
        ))}
      </div>

      <div className={`${box} space-y-1.5`} data-testid="partner-edit-window">
        <p className="text-[11px] font-extrabold text-[#D4AF37]">⏱ Délai de modification du dossier (après l'envoi)</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {[0, 1, 2, 6, 12, 24].map(h => (
            <button key={h} type="button" onClick={() => saveEditHours(h)} className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer ${editHours === h ? 'bg-[#D4AF37] text-black' : 'bg-white/5 light:bg-black/5 text-[#B8B3A5]'}`}>
              {h === 0 ? 'Aucun' : `${h} h`}
            </button>
          ))}
          <span className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{editHours === null ? '…' : editHours === 0 ? 'modification impossible' : `actuel : ${editHours} h`}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" data-testid="partner-tier-filter">
        {(['ALL', 'OR', 'ARGENT', 'BRONZE', 'INCOMPLETE'] as const).map(t => {
          const n = t === 'ALL' ? apps.length : apps.filter(a => a.dossier?.tier === t).length;
          return (
            <button key={t} type="button" onClick={() => setTierFilter(t)} className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer ${tierFilter === t ? 'bg-[#D4AF37] text-black' : 'bg-white/5 light:bg-black/5 text-[#B8B3A5]'}`}>
              {t === 'ALL' ? 'Tous' : TIER_LABELS[t]} ({n})
            </button>
          );
        })}
        {live && <span className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">● en direct · {live}</span>}
      </div>

      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
      ) : apps.length === 0 ? (
        <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">Aucune candidature dans cette liste.</p>
      ) : (
        apps.filter(a => tierFilter === 'ALL' || a.dossier?.tier === tierFilter).map(a => (
          <div key={a.uid} className={`${box} space-y-2`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-xs font-black break-words">{a.businessName}</h4>
                <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
                  {a.city}
                  {a.zone ? ` · ${a.zone}` : ''} · {a.phone} · {a.experienceYears} an(s) d'expérience
                </p>
                <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66] break-all">{a.email}</p>
              </div>
            </div>
            <p className="text-[11px]">{(a.categories || []).map((c: string) => PARTNER_CATEGORY_LABELS[c] || c).join(', ')}</p>
            <DossierDetails a={a} viewDoc={viewDoc} onSaveMarks={m => saveMarks(a.uid, m)} />
            {a.status === 'REJECTED' && a.rejectionReason && <p className="text-[11px] text-red-400">Motif : {a.rejectionReason}</p>}
            {a.status === 'PENDING' && (
              <div className="flex gap-2">
                <button type="button" disabled={busy === a.uid} onClick={() => review(a.uid, 'APPROVED')} className={`${gold} flex-1 flex items-center justify-center gap-1.5`}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Valider
                </button>
                <button type="button" disabled={busy === a.uid} onClick={() => review(a.uid, 'REJECTED')} className="flex-1 px-3 py-2 rounded-lg border border-red-500/40 text-red-400 text-[11px] font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer">
                  <XCircle className="w-3.5 h-3.5" />
                  Refuser
                </button>
              </div>
            )}
          </div>
        ))
      )}

      <ActivePartnersPanel setMsg={setMsg} />
      <CommissionsPanel setMsg={setMsg} />
      <ReportsPanel setMsg={setMsg} />

      {config && (
        <div className={`${box} space-y-3`}>
          <h4 className="text-xs font-black">Les 3 offres prestataires</h4>
          <label className="block text-[11px]">
            Durée d'un abonnement (jours)
            <input className={field} type="number" min={1} max={366} value={config.periodDays} onChange={e => setConfig({ ...config, periodDays: Number(e.target.value) })} />
          </label>
          {PARTNER_PLAN_IDS.map(id => {
            const p: any = config.plans[id];
            return (
              <div key={id} className="p-3 rounded-xl border border-[#181818] light:border-[#D8D0C2] space-y-2">
                <input className={`${field} font-bold`} value={p.name} onChange={e => updatePlan(id, 'name', e.target.value)} maxLength={40} />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[10px]">
                    Prix (FCFA)
                    <input className={field} type="number" min={0} disabled={id === 'BASIC'} value={p.priceXof} onChange={e => updatePlan(id, 'priceXof', Number(e.target.value))} />
                  </label>
                  <label className="text-[10px]">
                    Commission (%)
                    <input className={field} type="number" min={0} max={50} step="0.5" value={p.commissionRate} onChange={e => updatePlan(id, 'commissionRate', Number(e.target.value))} />
                  </label>
                  <label className="text-[10px]">
                    Interventions en même temps (vide = illimité)
                    <input
                      className={field}
                      type="number"
                      min={1}
                      value={p.maxActiveJobs ?? ''}
                      onChange={e => updatePlan(id, 'maxActiveJobs', e.target.value === '' ? null : Number(e.target.value))}
                    />
                  </label>
                  <label className="text-[10px]">
                    Interventions non confirmées tolérées
                    <input className={field} type="number" min={1} max={50} value={p.maxUnconfirmedJobs ?? 1} onChange={e => updatePlan(id, 'maxUnconfirmedJobs', Number(e.target.value))} />
                  </label>
                  <label className="text-[10px]">
                    Avantage de classement (0 à 100)
                    <input className={field} type="number" min={0} max={100} value={p.rankingBoost} onChange={e => updatePlan(id, 'rankingBoost', Number(e.target.value))} />
                  </label>
                </div>
                {id !== 'BASIC' && (
                  <label className="flex items-center gap-2 text-[11px]">
                    <input type="checkbox" checked={p.enabled} onChange={e => updatePlan(id, 'enabled', e.target.checked)} />
                    Offre proposée aux prestataires
                  </label>
                )}
              </div>
            );
          })}
          <button type="button" disabled={savingPlans} onClick={savePlans} className={`${gold} w-full`}>
            {savingPlans ? 'Enregistrement…' : 'Enregistrer les offres'}
          </button>
        </div>
      )}
    </div>
  );
};


// ---------------------------------------------------------------------------
// Prestataires actifs : suspendre, réactiver, changer d'offre
// ---------------------------------------------------------------------------
const ActivePartnersPanel: React.FC<{ setMsg: (m: string | null) => void }> = ({ setMsg }) => {
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const d = await api('/api/admin/partner/list');
    if (d.success) setPartners(d.partners || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (partnerId: string, st: string) => {
    if (st !== 'ACTIVE' && !window.confirm('Suspendre ce prestataire ? Il ne recevra plus de demandes.')) return;
    setBusy(partnerId);
    const d = await api('/api/admin/partner/status', { method: 'POST', body: { partnerId, status: st } });
    setMsg(d.success ? 'Statut mis à jour.' : d.error || 'Action impossible.');
    await load();
    setBusy(null);
  };

  const moderate = async (partnerId: string, action: 'REMOVE_PHOTO' | 'CLEAR_PROFILE', photoId?: string) => {
    const q = action === 'CLEAR_PROFILE' ? 'Vider tout le profil public de ce prestataire ?' : 'Retirer cette photo du portfolio ?';
    if (!window.confirm(q)) return;
    setBusy(partnerId);
    const d = await api('/api/admin/partner/profile-moderate', { method: 'POST', body: { partnerId, action, photoId } });
    setMsg(d.success ? 'Profil modéré. Le prestataire est prévenu.' : d.error || 'Action impossible.');
    await load();
    setBusy(null);
  };

  const setPlan = async (partnerId: string, planId: string) => {
    setBusy(partnerId);
    const d = await api('/api/admin/partner/set-plan', { method: 'POST', body: { partnerId, planId } });
    setMsg(d.success ? 'Offre mise à jour.' : d.error || 'Action impossible.');
    await load();
    setBusy(null);
  };

  return (
    <div className={`${box} space-y-3`}>
      <h4 className="text-xs font-black">Prestataires validés ({partners.length})</h4>
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
      ) : partners.length === 0 ? (
        <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Aucun prestataire validé pour le moment.</p>
      ) : (
        partners.map(p => (
          <div key={p.partnerId} className="p-3 rounded-xl border border-[#181818] light:border-[#D8D0C2] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black break-words">{p.businessName}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${p.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>{p.status}</span>
            </div>
            <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
              {p.city} · {p.completedJobsCount} intervention(s) · note {p.rating ? Number(p.rating).toFixed(1) : '—'}
              {p.commissionOwedXof > 0 ? ` · doit ${Number(p.commissionOwedXof).toLocaleString()} FCFA` : ''}
            </p>
            <div className="flex gap-2">
              <select className={field} value={p.planId} disabled={busy === p.partnerId} onChange={e => setPlan(p.partnerId, e.target.value)}>
                {PARTNER_PLAN_IDS.map(id => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
              {p.status === 'ACTIVE' ? (
                <button type="button" disabled={busy === p.partnerId} onClick={() => setStatus(p.partnerId, 'SUSPENDED')} className="px-3 py-2 rounded-lg border border-red-500/40 text-red-400 text-[11px] font-extrabold disabled:opacity-50 cursor-pointer shrink-0">
                  Suspendre
                </button>
              ) : (
                <button type="button" disabled={busy === p.partnerId} onClick={() => setStatus(p.partnerId, 'ACTIVE')} className={`${gold} shrink-0`}>
                  Réactiver
                </button>
              )}
            </div>
            <ReviewsModeration partnerId={p.partnerId} setMsg={setMsg} />
            {p.profile && ((p.profile.portfolio || []).length > 0 || p.profile.bio || p.profile.tagline) && (
              <details className="rounded-lg border border-[#181818] light:border-[#D8D0C2] p-2">
                <summary className="text-[11px] font-bold cursor-pointer">
                  Profil public et portfolio ({(p.profile.portfolio || []).length} photo(s))
                </summary>
                <div className="mt-2 space-y-2">
                  {p.profile.tagline && <p className="text-[11px] font-bold">{p.profile.tagline}</p>}
                  {p.profile.bio && <p className="text-[11px] whitespace-pre-line">{p.profile.bio}</p>}
                  <div className="grid grid-cols-3 gap-1.5">
                    {(p.profile.portfolio || []).map((ph: any) => (
                      <div key={ph.id} className="space-y-1">
                        <a href={ph.url} target="_blank" rel="noreferrer" className="block aspect-square rounded-lg overflow-hidden bg-black/20">
                          <img src={ph.url} alt={ph.caption || 'Réalisation'} loading="lazy" className="w-full h-full object-cover" />
                        </a>
                        <button type="button" disabled={busy === p.partnerId} onClick={() => moderate(p.partnerId, 'REMOVE_PHOTO', ph.id)} className="w-full py-1 rounded-md border border-red-500/40 text-red-400 text-[10px] font-extrabold disabled:opacity-50 cursor-pointer">
                          Retirer
                        </button>
                      </div>
                    ))}
                  </div>
                  <button type="button" disabled={busy === p.partnerId} onClick={() => moderate(p.partnerId, 'CLEAR_PROFILE')} className="w-full py-1.5 rounded-lg border border-red-500/40 text-red-400 text-[10px] font-extrabold disabled:opacity-50 cursor-pointer">
                    Vider tout le profil public
                  </button>
                </div>
              </details>
            )}
          </div>
        ))
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Commissions : à confirmer, contestées, réglées
// ---------------------------------------------------------------------------
const ReviewsModeration: React.FC<{ partnerId: string; setMsg: (m: string | null) => void }> = ({ partnerId, setMsg }) => {
  const [items, setItems] = useState<any[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const d = await api(`/api/admin/partner/reviews?partnerId=${encodeURIComponent(partnerId)}`);
    if (d.success) setItems(d.items || []);
    else setMsg(d.error || 'Chargement impossible.');
  }, [partnerId, setMsg]);

  const toggle = async (requestId: string, hidden: boolean) => {
    setBusy(requestId);
    const d = await api('/api/admin/partner/review-hide', { method: 'POST', body: { requestId, hidden } });
    setMsg(d.success ? (hidden ? 'Commentaire masqué aux clients.' : 'Commentaire de nouveau visible.') : d.error || 'Action impossible.');
    await load();
    setBusy(null);
  };

  return (
    <details className="rounded-lg border border-[#181818] light:border-[#D8D0C2] p-2" onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open && items === null) load(); }}>
      <summary className="text-[11px] font-bold cursor-pointer">Commentaires des clients</summary>
      <div className="mt-2 space-y-1.5">
        {items === null ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
        ) : items.length === 0 ? (
          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Aucun commentaire.</p>
        ) : (
          items.map(i => (
            <div key={i.requestId} className="p-2 rounded-lg border border-[#181818] light:border-[#D8D0C2] text-[11px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <b>★ {i.stars}/5</b>
                <span className={i.hidden ? 'text-red-400 font-bold' : 'opacity-60'}>{i.hidden ? 'Masqué' : 'Visible'}</span>
              </div>
              <p className="italic">« {i.comment} »</p>
              <button type="button" disabled={busy === i.requestId} onClick={() => toggle(i.requestId, !i.hidden)} className="px-2 py-1 rounded-md border border-red-500/40 text-red-400 text-[10px] font-extrabold disabled:opacity-50 cursor-pointer">
                {i.hidden ? 'Rendre visible' : 'Masquer'}
              </button>
            </div>
          ))
        )}
      </div>
    </details>
  );
};

const REPORT_REASON_LABELS: Record<string, string> = {
  NO_SHOW: "Ne s'est pas présenté",
  OVERCHARGE: 'Prix abusif',
  BAD_BEHAVIOR: 'Comportement irrespectueux',
  POOR_WORK: 'Travail mal fait',
  FRAUD: 'Arnaque ou fraude',
  OTHER: 'Autre',
};

const ReportsPanel: React.FC<{ setMsg: (m: string | null) => void }> = ({ setMsg }) => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await api('/api/admin/partner/reports');
    if (d.success) setItems(d.items || []);
    else setMsg(d.error || 'Chargement impossible.');
    setLoading(false);
  }, [setMsg]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (reportId: string, decision: 'RESOLVED' | 'DISMISSED') => {
    setBusy(reportId);
    const d = await api('/api/admin/partner/reports/resolve', { method: 'POST', body: { reportId, decision } });
    setMsg(d.success ? 'Signalement classé.' : d.error || 'Action impossible.');
    await load();
    setBusy(null);
  };

  const suspend = async (partnerId: string) => {
    if (!window.confirm('Suspendre ce prestataire ? Il ne recevra plus de demandes tant que tu ne le réactives pas.')) return;
    setBusy(partnerId);
    const d = await api('/api/admin/partner/status', { method: 'POST', body: { partnerId, status: 'SUSPENDED' } });
    setMsg(d.success ? 'Prestataire suspendu. Il est prévenu.' : d.error || 'Action impossible.');
    setBusy(null);
  };

  const open = items.filter(i => i.status === 'OPEN');
  return (
    <div className={`${box} space-y-3`}>
      <h4 className="text-xs font-black">Signalements de prestataires ({open.length} à traiter)</h4>
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">
        Un client peut signaler un prestataire après une intervention. Tu peux suspendre le prestataire directement ici. Pour bloquer un citoyen, utilise « Utilisateurs » avec son compte indiqué.
      </p>
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
      ) : items.length === 0 ? (
        <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Aucun signalement.</p>
      ) : (
        items.map(i => (
          <div key={i.reportId} className="p-3 rounded-xl border border-[#181818] light:border-[#D8D0C2] space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black">{i.businessName || 'Prestataire'}</span>
              <span className={i.status === 'OPEN' ? 'text-amber-400 font-bold' : 'text-[#B8B3A5]'}>
                {i.status === 'OPEN' ? 'À traiter' : i.status === 'RESOLVED' ? 'Traité' : 'Classé sans suite'}
              </span>
            </div>
            <div>Motif : <b>{REPORT_REASON_LABELS[i.reason] || i.reason}</b>{i.partnerReportCount > 1 ? ` · ${i.partnerReportCount} signalements pour ce prestataire` : ''}</div>
            {i.details && <div className="italic opacity-90">« {i.details} »</div>}
            <div className="opacity-60">{i.createdAt ? new Date(i.createdAt).toLocaleString('fr-FR') : ''} · compte client : {String(i.clientUid || '').slice(0, 8)}…</div>
            {i.partnerId && (
              <button type="button" disabled={busy === i.partnerId} onClick={() => suspend(i.partnerId)} className="px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-400 text-[10px] font-extrabold disabled:opacity-50 cursor-pointer">
                Suspendre ce prestataire
              </button>
            )}
            {i.status === 'OPEN' && (
              <div className="flex gap-2 pt-1">
                <button type="button" disabled={busy === i.reportId} onClick={() => decide(i.reportId, 'RESOLVED')} className={gold}>Traité</button>
                <button type="button" disabled={busy === i.reportId} onClick={() => decide(i.reportId, 'DISMISSED')} className="px-3 py-2 rounded-lg border border-[#D4AF37]/40 text-[11px] font-extrabold disabled:opacity-50 cursor-pointer">Sans suite</button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
};

const COMMISSION_TABS: Array<[string, string]> = [
  ['PENDING_CONFIRMATION', 'À confirmer'],
  ['DISPUTED', 'Contestées'],
  ['CHARGED', 'Prélevées'],
  ['PARTIAL', 'Partielles'],
  ['WAIVED', 'Annulées'],
  ['REFUNDED', 'Remboursées'],
];

const CommissionsPanel: React.FC<{ setMsg: (m: string | null) => void }> = ({ setMsg }) => {
  const [tab, setTab] = useState('PENDING_CONFIRMATION');
  const [items, setItems] = useState<any[]>([]);
  const [owed, setOwed] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await api(`/api/admin/partner/commissions?status=${tab}`);
    if (d.success) {
      setItems(d.items || []);
      setOwed(d.owed || []);
    } else setMsg(d.error || 'Chargement impossible.');
    setLoading(false);
  }, [tab, setMsg]);

  useEffect(() => {
    load();
  }, [load]);

  const resolve = async (requestId: string, action: 'CHARGE' | 'WAIVE' | 'REFUND') => {
    const label = action === 'CHARGE' ? 'Prélever cette commission maintenant ?' : action === 'WAIVE' ? 'Annuler cette commission (rien ne sera prélevé) ?' : 'Rendre la commission au prestataire ?';
    if (!window.confirm(label)) return;
    setBusy(requestId);
    const d = await api('/api/admin/partner/commission/resolve', { method: 'POST', body: { requestId, action } });
    setMsg(d.success ? 'Décision enregistrée.' : d.error || 'Action impossible.');
    await load();
    setBusy(null);
  };

  const settleDue = async () => {
    setBusy('settle');
    const d = await api('/api/admin/partner/commissions/settle-due', { method: 'POST', body: {} });
    setMsg(d.success ? `${d.settled} commission(s) échue(s) prélevée(s).` : d.error || 'Action impossible.');
    await load();
    setBusy(null);
  };

  return (
    <div className={`${box} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-black">Commissions</h4>
        <button type="button" disabled={busy === 'settle'} onClick={settleDue} className={gold}>
          Régler les commissions échues (24 h)
        </button>
      </div>
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">
        La commission n'est prélevée qu'après confirmation du client, ou 24 h après la fin sans contestation. Si le client conteste, rien n'est prélevé tant que tu n'as pas décidé.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {COMMISSION_TABS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${tab === id ? 'bg-[#D4AF37] text-black' : 'bg-white/5 light:bg-black/5 text-[#B8B3A5]'}`}>
            {label}
          </button>
        ))}
      </div>
      {owed.length > 0 && (
        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px]">
          <b>Commissions en retard (solde insuffisant) :</b>
          {owed.map(o => (
            <div key={o.partnerId}>
              {o.businessName} : {Number(o.commissionOwedXof).toLocaleString()} FCFA
            </div>
          ))}
        </div>
      )}
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
      ) : items.length === 0 ? (
        <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Rien dans cette liste.</p>
      ) : (
        items.map(i => (
          <div key={i.requestId} className="p-3 rounded-xl border border-[#181818] light:border-[#D8D0C2] space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-black">{PARTNER_CATEGORY_LABELS[i.category] || i.category}</span>
              <span className="font-black text-[#D4AF37]">{Number(i.partnerCommission?.commissionXof || 0).toLocaleString()} FCFA</span>
            </div>
            <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66] break-all">
              Demande {i.requestId} · prix {Number(i.estimatedPrice).toLocaleString()} FCFA · {i.partnerCommission?.ratePercent} %
            </p>
            {i.partnerCommission?.disputeNote && <p className="text-[11px] text-amber-300">Note du client : {i.partnerCommission.disputeNote}</p>}
            {(i.partnerCommission?.status === 'PENDING_CONFIRMATION' || i.partnerCommission?.status === 'DISPUTED') && (
              <div className="flex gap-2">
                <button type="button" disabled={busy === i.requestId} onClick={() => resolve(i.requestId, 'CHARGE')} className={`${gold} flex-1`}>
                  Prélever
                </button>
                <button type="button" disabled={busy === i.requestId} onClick={() => resolve(i.requestId, 'WAIVE')} className="flex-1 px-3 py-2 rounded-lg border border-[#D4AF37]/40 text-[#D4AF37] text-[11px] font-extrabold disabled:opacity-50 cursor-pointer">
                  Annuler la commission
                </button>
              </div>
            )}
            {(i.partnerCommission?.status === 'CHARGED' || i.partnerCommission?.status === 'PARTIAL') && (
              <button type="button" disabled={busy === i.requestId} onClick={() => resolve(i.requestId, 'REFUND')} className="px-3 py-2 rounded-lg border border-[#D4AF37]/40 text-[#D4AF37] text-[11px] font-extrabold disabled:opacity-50 cursor-pointer">
                Rembourser le prestataire
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
};
