import React from 'react';
import { FounderCenter } from '../founder/FounderCenter';

interface SuperFounderDashboardViewProps {
  onBack: () => void;
}

export const SuperFounderDashboardView: React.FC<SuperFounderDashboardViewProps> = ({ onBack }) => {
  return <FounderCenter onBack={onBack} />;
};
