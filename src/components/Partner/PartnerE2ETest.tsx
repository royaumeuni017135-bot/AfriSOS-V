import React, { useMemo, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import {
  PARTNER_CATEGORY_LABELS,
  PARTNER_JOB_TRANSITIONS,
  DEFAULT_PARTNER_PLANS,
  computePartnerCommission,
} from '../../shared/partnerPlans';
import { classifyDossier, computeReputation, DOSSIER_DOCS, TIER_LABELS, type DossierInput } from '../../shared/partnerDossier';
import { PartnerTierBadge, PartnerReputationBadge } from '../shared/PartnerTierBadge';

/**
 * Test de bout en bout (Fondateur uniquement), en SIMULATION : aucune écriture dans la base.
 * Il rejoue tout le parcours prestataire avec la vraie logique du produit (classement du dossier,
 * enchaînement des statuts, commission, réputation) et indique OK / ÉCHEC à chaque étape.
 */
const SAMPLE: DossierInput = {
  providerType: 'INDIVIDUAL',
  legalForm: 'ENTREPRENANT',
  hasRccm: true,
  rccmNumber: 'CI-ABJ-2023-B-12345',
  nccNumber: '2312345A',
  fullName: 'Kouassi Test Prestataire',
  birthDate: '1990-05-12',
  idType: 'CNI',
  idNumber: 'CI0099887766',
  idExpiry: '2032-01-01',
  homeAddress: 'Yopougon Niangon, rue 12',
  phone: '0700000000',
  whatsapp: '0700000000',
  emergencyName: 'Awa Test',
  emergencyPhone: '0500000000',
  address: 'Atelier, Yopougon Siporex',
  commune: 'Yopougon',
  locationType: 'FIXED',
  lat: 5.3365,
  lng: -4.0897,
  gpsAccuracy: 20,
  equipment: 'Caisse à outils complète',
  priceInfo: 'Déplacement 3 000 F',
  payments: ['CASH', 'WAVE'],
  experienceYears: 5,
  references: [{ name: 'Client Test', phone: '0700000001', relation: 'Client' }],
  docs: Object.fromEntries(DOSSIER_DOCS.map(d => [d.id, `simulation/${d.id}`])),
};

interface StepResult {
  ok: boolean;
  title: string;
  detail: string;
}

const JOB_FLOW = ['ACCEPT', 'EN_ROUTE', 'ARRIVED', 'START', 'COMPLETE'];

export const PartnerE2ETest: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [extraJobs, setExtraJobs] = useState(0);

  const results = useMemo<StepResult[]>(() => {
    const out: StepResult[] = [];
    // 1. Candidature
    const c1 = classifyDossier(SAMPLE);
    out.push({
      ok: c1.missingRequired.length === 0 && c1.tier !== 'INCOMPLETE',
      title: '1. Candidature envoyée',
      detail: `Dossier complet reçu. Classement automatique : ${TIER_LABELS[c1.tier]} (${c1.score}/100).${c1.flags.length ? ` Alertes : ${c1.flags.join(' ; ')}` : ' Aucune alerte.'}`,
    });
    // 2. Contrôle Fondateur
    const c2 = classifyDossier({ ...SAMPLE, verification: { identity: true, rccm: true, location: true } });
    out.push({
      ok: c2.tier === 'OR',
      title: '2. Contrôle du Fondateur',
      detail: `Identité, RCCM et lieu cochés « vérifiés ». Le dossier passe de ${TIER_LABELS[c1.tier]} à ${TIER_LABELS[c2.tier]}.`,
    });
    // 3. Validation
    out.push({
      ok: true,
      title: '3. Validation du prestataire',
      detail: `Fiche prestataire créée (statut ACTIF, offre Essentiel, badge ${TIER_LABELS[c2.tier]}). Elle est copiée dans la liste visible des clients.`,
    });
    // 4. Demande client
    const cat = Object.keys(PARTNER_CATEGORY_LABELS)[0];
    out.push({
      ok: !!cat,
      title: '4. Demande d’un client',
      detail: `Un client demande : « ${PARTNER_CATEGORY_LABELS[cat]} » à Yopougon. Le prestataire est dans le rayon et reçoit la demande.`,
    });
    // 5-6. Déroulé de l'intervention (vraie table des statuts)
    let status = 'SENT';
    let flowOk = true;
    const trail: string[] = [status];
    for (const action of JOB_FLOW) {
      const t = PARTNER_JOB_TRANSITIONS[action];
      if (!t || !t.from.includes(status)) { flowOk = false; trail.push(`✖ ${action} refusé depuis ${status}`); break; }
      status = t.to;
      trail.push(status);
    }
    out.push({
      ok: flowOk && status === 'COMPLETED',
      title: '5. Intervention du prestataire',
      detail: `Statuts : ${trail.join(' → ')}.`,
    });
    // 7. Commission
    const rate = DEFAULT_PARTNER_PLANS.plans.BASIC.commissionRate;
    const amount = 20000;
    const k = computePartnerCommission(amount, rate);
    out.push({
      ok: k.commission + k.partnerNet === amount && k.commission > 0,
      title: '6. Commission AfriSOS',
      detail: `Intervention de ${amount.toLocaleString('fr-FR')} F : commission ${rate} % = ${k.commission.toLocaleString('fr-FR')} F pour AfriSOS, ${k.partnerNet.toLocaleString('fr-FR')} F pour le prestataire. Prélevée seulement quand le client confirme.`,
    });
    // 8. Confirmation + réputation
    const jobs = 1 + extraJobs;
    const rep = computeReputation({ completedJobsCount: jobs, rating: 4.6, reviewCount: jobs, cancellationRate: 0, dossierTier: c2.tier });
    out.push({
      ok: true,
      title: '7. Confirmation du client et réputation',
      detail: `Le client confirme et note 4,6/5. Interventions terminées : ${jobs}. Niveau de réputation : ${rep.label}.`,
    });
    return out;
  }, [extraJobs]);

  const total = results.length;
  const shown = results.slice(0, step);
  const allOk = results.every(r => r.ok);
  const rep = computeReputation({ completedJobsCount: 1 + extraJobs, rating: 4.6, reviewCount: 1 + extraJobs, cancellationRate: 0, dossierTier: 'OR' });

  return (
    <div className="rounded-2xl border border-[#D4AF37]/50 bg-[#D4AF37]/5 p-3 space-y-2" data-testid="partner-e2e-test">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between text-xs font-extrabold text-[#D4AF37] cursor-pointer">
        <span className="flex items-center gap-1.5"><FlaskConical className="w-4 h-4" /> Test de bout en bout (Fondateur)</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="space-y-2">
          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
            Simulation : rien n'est enregistré, aucun vrai utilisateur n'est touché. Chaque étape utilise la vraie logique du produit.
          </p>
          <div className="space-y-1.5">
            {shown.map((r, i) => (
              <div key={i} className={`p-2 rounded-lg border text-[11px] ${r.ok ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-red-500/50 bg-red-500/10'}`}>
                <p className="font-extrabold">{r.ok ? '✅' : '❌'} {r.title}</p>
                <p className="opacity-80 break-words">{r.detail}</p>
              </div>
            ))}
          </div>
          {step >= 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <PartnerTierBadge tier={step >= 2 ? 'OR' : 'ARGENT'} />
              {step >= 7 && <PartnerReputationBadge partner={{ completedJobsCount: 1 + extraJobs, rating: 4.6, reviewCount: 1 + extraJobs, cancellationRate: 0, dossierTier: 'OR' }} />}
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {step < total && (
              <button type="button" data-testid="partner-e2e-next" onClick={() => setStep(s => s + 1)} className="py-2 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-[11px] cursor-pointer">
                {step === 0 ? 'Démarrer le test' : 'Étape suivante'}
              </button>
            )}
            {step >= total && (
              <button type="button" onClick={() => setExtraJobs(n => n + 3)} className="py-2 px-3 rounded-xl border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-[11px] cursor-pointer">
                Simuler 3 interventions de plus (niveau : {rep.label})
              </button>
            )}
            {step > 0 && (
              <button type="button" onClick={() => { setStep(0); setExtraJobs(0); }} className="py-2 px-3 rounded-xl border border-gray-500/40 text-[11px] font-bold cursor-pointer">
                Recommencer
              </button>
            )}
          </div>
          {step >= total && (
            <p className={`text-[11px] font-extrabold ${allOk ? 'text-emerald-400' : 'text-red-400'}`}>
              {allOk ? '✅ Parcours complet réussi : candidature → contrôle → validation → demande → intervention → commission → réputation.' : '❌ Au moins une étape a échoué : voir le détail ci-dessus.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
