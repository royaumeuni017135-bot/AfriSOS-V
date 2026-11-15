import React, { useState } from 'react';
import { Clock, MapPin, X } from 'lucide-react';
import type { PartnerProfile } from '../../types';

export function partnerProfileHasContent(p?: PartnerProfile | null): boolean {
  if (!p) return false;
  return Boolean(p.tagline || p.bio || (p.specialties || []).length || (p.prices || []).length || (p.portfolio || []).length);
}

/** Présentation + réalisations d'un prestataire, vue par le client (réutilisée en aperçu côté prestataire). */
export const PartnerProfileCard: React.FC<{ profile: PartnerProfile; className?: string }> = ({ profile, className = '' }) => {
  const [zoom, setZoom] = useState<{ url: string; caption?: string } | null>(null);
  const photos = (profile.portfolio || []).filter(x => /^(https:\/\/|blob:)/i.test(x.url));
  return (
    <div data-testid="partner-profile-card" className={`space-y-3 text-xs ${className}`}>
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
        <div className="fixed inset-0 z-[200] bg-black/90 flex flex-col items-center justify-center p-4" onClick={() => setZoom(null)}>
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
