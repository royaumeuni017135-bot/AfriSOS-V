import React from 'react';
import { OffersPage } from './OffersPage';
import { ModuleStatusGuard } from './ModuleStatusGuard';

interface MonetizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFamily?: () => void;
}

/** « Offres & abonnements » : ouvre directement la page complète (plus de pop-up intermédiaire). */
export const MonetizationDrawer: React.FC<MonetizationDrawerProps> = ({ isOpen, onClose, onOpenFamily }) => {
  if (!isOpen) return null;
  return (
    <ModuleStatusGuard moduleId="monetization" onBack={onClose} onGoHome={onClose}>
      <OffersPage isOpen onClose={onClose} onOpenFamily={() => { onClose(); onOpenFamily?.(); }} />
    </ModuleStatusGuard>
  );
};
