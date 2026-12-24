import React from 'react';
import { OffersPage } from './OffersPage';
import { ModuleStatusGuard } from './ModuleStatusGuard';

interface MonetizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFamily?: () => void;
  initialManageOpen?: boolean;
}

/** « Offres & abonnements » : ouvre directement la page complète (plus de pop-up intermédiaire). */
export const MonetizationDrawer: React.FC<MonetizationDrawerProps> = ({ isOpen, onClose, onOpenFamily, initialManageOpen = false }) => {
  if (!isOpen) return null;
  return (
    <ModuleStatusGuard moduleId="monetization" onBack={onClose} onGoHome={onClose}>
      <OffersPage isOpen onClose={onClose} initialManageOpen={initialManageOpen} onOpenFamily={() => { onClose(); onOpenFamily?.(); }} />
    </ModuleStatusGuard>
  );
};
