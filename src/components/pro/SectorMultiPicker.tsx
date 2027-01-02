import React from 'react';
import { InfoBubble } from '../ui/InfoBubble';
import { MAX_EXTRA_SECTORS } from '../../shared/businessSectors';
import { useProLanguage } from '../../context/ProLanguageContext';

interface Option { value: string; label: string }

interface Props {
  /** Secteurs proposés (déjà filtrés selon les modules actifs) */
  options: Option[];
  primary: string;
  extras: string[];
  onExtrasChange: (next: string[]) => void;
  sectorLabel: string;
  onSectorLabelChange: (v: string) => void;
  /** Statut de validation du nom « Autre » (affiché seulement en modification) */
  labelStatus?: 'pending' | 'approved' | 'rejected';
}

/** Secteurs supplémentaires (facultatif) + nom du secteur « Autre » (soumis à validation). */
export const SectorMultiPicker: React.FC<Props> = ({ options, primary, extras, onExtrasChange, sectorLabel, onSectorLabelChange, labelStatus }) => {
  const { t } = useProLanguage();
  const choices = options.filter((o) => o.value !== primary);
  const hasAutre = primary === 'Autre' || extras.includes('Autre');
  const toggle = (v: string) => {
    if (extras.includes(v)) onExtrasChange(extras.filter((x) => x !== v));
    else if (extras.length < MAX_EXTRA_SECTORS) onExtrasChange([...extras, v]);
  };
  return (
    <div className="space-y-2" data-testid="sector-multi-picker">
      <div className="flex items-center gap-2 px-1">
        <span className="text-xs font-black uppercase text-gray-400">{t('Autres secteurs (facultatif)', 'Other sectors (optional)')}</span>
        <InfoBubble variant="icon" title={t('Secteurs', 'Sectors')} long testId="sector-help">
          <p><strong>{t('Le secteur choisi plus haut est votre secteur principal.', 'The sector chosen above is your main sector.')}</strong> {t('Il adapte les mots de votre espace (véhicules, bus, postes…).', 'It adapts the words in your space (vehicles, buses, posts…).')}</p>
          <p>{t(`Si votre entreprise fait aussi autre chose, cochez jusqu'à ${MAX_EXTRA_SECTORS} secteurs en plus. Ils s'affichent sur votre profil.`, `If your company does other things too, tick up to ${MAX_EXTRA_SECTORS} more sectors. They appear on your profile.`)}</p>
          <p>{t("« Autre » : écrivez ce que vous faites. AfriSOS vérifie ce nom avant de l'accepter. Votre espace fonctionne pendant la vérification.", '“Other”: write what you do. AfriSOS checks this name before accepting it. Your space works during the check.')}</p>
        </InfoBubble>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {choices.map((o) => {
          const on = extras.includes(o.value);
          const full = !on && extras.length >= MAX_EXTRA_SECTORS;
          return (
            <button key={o.value} type="button" aria-pressed={on} disabled={full} onClick={() => toggle(o.value)}
              className={`min-h-[36px] px-3 rounded-full text-xs font-bold border cursor-pointer disabled:opacity-40 ${on ? 'bg-[#D4AF37] text-[#171513] border-[#D4AF37]' : 'bg-white dark:bg-[#121620] text-[#171513] dark:text-white border-gray-300 dark:border-gray-700'}`}>
              {o.label}
            </button>
          );
        })}
      </div>
      {hasAutre && (
        <div className="space-y-1">
          <input type="text" value={sectorLabel} maxLength={40} onChange={(e) => onSectorLabelChange(e.target.value.slice(0, 40))}
            placeholder={t('Écrivez votre activité (ex: Pharmacie)', 'Write your activity (e.g. Pharmacy)')} aria-label={t('Nom de votre activité', 'Name of your activity')}
            className="w-full min-h-[48px] px-4 rounded-xl bg-gray-50 dark:bg-[#070B14] border border-gray-100 dark:border-gray-800 focus:border-[#D4AF37] outline-none text-sm" />
          <p className="text-[11px] px-1 text-[#8A6A12] dark:text-[#D4AF37] font-bold">
            {labelStatus === 'approved' ? t('✓ Activité validée par AfriSOS.', '✓ Activity approved by AfriSOS.')
              : labelStatus === 'rejected' ? t("✗ Activité refusée : choisissez un autre nom ou un secteur de la liste.", '✗ Activity refused: pick another name or a listed sector.')
              : t("Ce nom sera envoyé à AfriSOS pour validation.", 'This name will be sent to AfriSOS for approval.')}
          </p>
        </div>
      )}
    </div>
  );
};
