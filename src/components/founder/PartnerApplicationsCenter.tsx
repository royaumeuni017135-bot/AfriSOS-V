import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { auth } from '../../config/firebase';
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

export const PartnerApplicationsCenter: React.FC = () => {
  const [status, setStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [config, setConfig] = useState<PartnerPlansConfig | null>(null);
  const [savingPlans, setSavingPlans] = useState(false);

  const loadApps = useCallback(async () => {
    setLoading(true);
    const d = await api(`/api/admin/partner/applications?status=${status}`);
    if (d.success) setApps(d.applications || []);
    else setMsg(d.error || 'Chargement impossible.');
    setLoading(false);
  }, [status]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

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

  const review = async (uid: string, decision: 'APPROVED' | 'REJECTED') => {
    let reason = '';
    if (decision === 'REJECTED') {
      reason = (window.prompt('Motif du refus (visible par le candidat) :') || '').trim();
      if (reason.length < 3) return;
    } else if (!window.confirm('Valider ce prestataire ? Son espace sera ouvert tout de suite.')) {
      return;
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
          <h3 className="text-sm font-extrabold text-[#F5F1E6] light:text-[#2D2821]">Prestataires : candidatures & offres</h3>
          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Valider les candidatures et régler les 3 offres d'abonnement.</p>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs">{msg}</div>}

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

      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
      ) : apps.length === 0 ? (
        <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">Aucune candidature dans cette liste.</p>
      ) : (
        apps.map(a => (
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
            <p className="text-[11px] break-words">{a.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                ["Pièce d'identité", a.idDocKey],
                ['Selfie', a.selfieKey],
                ['Justificatif', a.proofKey],
              ]
                .filter(([, k]) => !!k)
                .map(([label, k]) => (
                  <button key={String(label)} type="button" onClick={() => viewDoc(String(k))} className="px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#D4AF37] text-[11px] font-bold cursor-pointer">
                    Voir : {label}
                  </button>
                ))}
            </div>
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
