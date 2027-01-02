import React from 'react';
import { OffersPage, type RayonId } from './OffersPage';
import { ModuleStatusGuard } from './ModuleStatusGuard';

interface MonetizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFamily?: () => void;
  initialManageOpen?: boolean;
  /** Un seul rayon d'offres (Espace Pro : « biz »). */
  onlyRayon?: RayonId;
}

/** « Offres & abonnements » : ouvre directement la page complète (plus de pop-up intermédiaire). */
export const MonetizationDrawer: React.FC<MonetizationDrawerProps> = ({ isOpen, onClose, onOpenFamily, initialManageOpen = false, onlyRayon }) => {
  if (!isOpen) return null;
  return (
    <ModuleStatusGuard moduleId="monetization" onBack={onClose} onGoHome={onClose}>
      <OffersPage isOpen onClose={onClose} initialManageOpen={initialManageOpen} onlyRayon={onlyRayon} onOpenFamily={() => { onClose(); onOpenFamily?.(); }} />
    </ModuleStatusGuard>
  );
};
