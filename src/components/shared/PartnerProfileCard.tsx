import React, { useState } from 'react';
import { Clock, MapPin, X } from 'lucide-react';
import type { PartnerProfile } from '../../types';
import { PAYMENT_METHODS } from '../../shared/partnerDossier';
import { PARTNER_CATEGORY_LABELS } from '../../shared/partnerPlans';
import { PartnerTierBadge, PartnerReputationBadge } from './PartnerTierBadge';

const chip = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[10px] font-bold';

/** « Infos clés » pour reconnaître vite un prestataire : expérience, ancienneté, langues, paiements. */
export const PartnerKeyFacts: React.FC<{ profile: PartnerProfile; jobs?: number }> = ({ profile, jobs }) => {
  const f = profile.facts || {};
  const since = f.memberSince ? new Date(f.memberSince) : null;
  const pays = (f.payments || []).map(id => PAYMENT_METHODS.find(m => m.id === id)?.label || id);
  const items: string[] = [];
  if (typeof jobs === 'number' && jobs > 0) items.push(`✅ ${jobs} intervention(s) réussie(s)`);
  if (f.experienceYears) items.push(`🛠 ${f.experienceYears} an(s) d'expérience`);
  if (since && !Number.isNaN(since.getTime())) items.push(`📅 Membre depuis ${since.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`);
  if ((f.languages || []).length) items.push(`🗣 ${f.languages!.join(', ')}`);
  if (pays.length) items.push(`💳 ${pays.join(', ')}`);
  if (items.length === 0) return null;
  return (
    <div data-testid="partner-key-facts" className="flex flex-wrap gap-1.5">
      {items.map(t => (
        <span key={t} className={chip}>{t}</span>
      ))}
    </div>
  );
};

export interface PartnerHeroInfo {
  name: string;
  tier?: string | null;
  rating?: number;
  reviewCount?: number;
  completedJobsCount?: number;
  categories?: string[];
  verified?: boolean;
  availability?: string;
}

/** Carte d'identité du prestataire : photo, nom, confiance, note, chiffres clés. */
export const PartnerHero: React.FC<{ info: PartnerHeroInfo; profile: PartnerProfile }> = ({ info, profile }) => {
  const initials = info.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?';
  const photoOk = profile.photo && /^(https:\/\/|blob:)/i.test(profile.photo);
  const online = info.availability === 'AVAILABLE';
  return (
    <div data-testid="partner-hero" className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 text-lg font-black text-[#D4AF37]">
          {photoOk ? <img src={profile.photo} alt={info.name} className="w-full h-full object-cover" /> : initials}
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-black truncate">{info.name}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <PartnerTierBadge tier={info.tier} />
            <PartnerReputationBadge partner={{ completedJobsCount: info.completedJobsCount, rating: info.rating, reviewCount: info.reviewCount, dossierTier: info.tier }} />
            {info.verified && <span className={chip}>✔ Identité vérifiée AfriSOS</span>}
          </div>
          <p className="text-[11px]">
            <span className="font-black text-[#D4AF37]">★ {info.reviewCount ? Number(info.rating).toFixed(1) : '—'}</span>
            <span className="opacity-70"> · {info.reviewCount || 0} avis · </span>
            <span className={online ? 'text-emerald-400 font-bold' : 'opacity-70'}>{online ? 'Disponible' : 'Hors ligne'}</span>
          </p>
        </div>
      </div>
      {(info.categories || []).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {info.categories!.map(c => (
            <span key={c} className={chip}>{PARTNER_CATEGORY_LABELS[c] || c}</span>
          ))}
        </div>
      )}
      <PartnerKeyFacts profile={profile} jobs={info.completedJobsCount} />
    </div>
  );
};

export function partnerProfileHasContent(p?: PartnerProfile | null): boolean {
  if (!p) return false;
  return Boolean(p.photo || p.tagline || p.bio || (p.specialties || []).length || (p.prices || []).length || (p.portfolio || []).length);
}

/** Présentation + réalisations d'un prestataire, vue par le client (réutilisée en aperçu côté prestataire). */
export const PartnerProfileCard: React.FC<{ profile: PartnerProfile; className?: string; hero?: PartnerHeroInfo; jobs?: number }> = ({ profile, className = '', hero, jobs }) => {
  const [zoom, setZoom] = useState<{ url: string; caption?: string } | null>(null);
  const photos = (profile.portfolio || []).filter(x => /^(https:\/\/|blob:)/i.test(x.url));
  return (
    <div data-testid="partner-profile-card" className={`space-y-3 text-xs ${className}`}>
      {hero ? <PartnerHero info={hero} profile={profile} /> : <PartnerKeyFacts profile={profile} jobs={jobs} />}
      {profile.tagline && <p className="text-sm font-extrabold text-[#D4AF37]">{profile.tagline}</p>}
      {profile.bio && <p className="leading-relaxed whitespace-pre-line">{profile.bio}</p>}
      {(profile.specialties || []).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {profile.specialties!.map(sp => (
            <span key={sp} className="px-2 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[10px] font-bold">{sp}</span>
          ))}
        </div>
      )}
      {(profile.prices || []).length > 0 && (
        <div className="space-y-1">
          <p className="text-[10px] font-black uppercase tracking-wide opacity-70">Tarifs indicatifs</p>
          {profile.prices!.map((x, i) => (
            <div key={`${x.label}${i}`} className="flex justify-between gap-2 border-b border-white/5 light:border-black/5 pb-1">
              <span>{x.label}</span>
              <span className="font-bold shrink-0">{x.price > 0 ? `${x.price.toLocaleString('fr-FR')} FCFA` : 'Sur devis'}</span>
            </div>
          ))}
        </div>
      )}
      {(profile.hours || profile.zones) && (
        <div className="space-y-0.5 text-[11px] opacity-90">
          {profile.hours && <p className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-[#D4AF37]" />{profile.hours}</p>}
          {profile.zones && <p className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />{profile.zones}</p>}
        </div>
      )}
      <p data-testid="partner-contact-note" className="text-[11px] opacity-90 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-1.5">
        📞 Appel et WhatsApp : le numéro du prestataire s'affiche dès qu'il accepte votre demande.
      </p>
      {photos.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-black uppercase tracking-wide opacity-70">Réalisations ({photos.length})</p>
          <div className="grid grid-cols-3 gap-1.5">
            {photos.map(ph => (
              <button key={ph.id} type="button" onClick={() => setZoom({ url: ph.url, caption: ph.caption })} className="aspect-square rounded-lg overflow-hidden bg-black/20 cursor-pointer">
                <img src={ph.url} alt={ph.caption || 'Réalisation'} loading="lazy" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
      {zoom && (
        <div className="fixed inset-0 z-[200] bg-black/90 backdrop-blur-lg flex flex-col items-center justify-center p-4" onClick={() => setZoom(null)}>
          <button type="button" aria-label="Fermer" className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white cursor-pointer" onClick={() => setZoom(null)}>
            <X className="w-5 h-5" />
          </button>
          <img src={zoom.url} alt={zoom.caption || 'Réalisation'} className="max-h-[80vh] max-w-full rounded-xl object-contain" onClick={e => e.stopPropagation()} />
          {zoom.caption && <p className="mt-3 text-sm text-white text-center">{zoom.caption}</p>}
        </div>
      )}
    </div>
  );
};
