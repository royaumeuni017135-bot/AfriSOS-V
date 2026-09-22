import React, { useState } from 'react';
import { FounderCenter } from '../founder/FounderCenter';
import { FounderEntryAnimation } from '../founder/FounderEntryAnimation';

interface SuperFounderDashboardViewProps {
  onBack: () => void;
}

export const SuperFounderDashboardView: React.FC<SuperFounderDashboardViewProps> = ({ onBack }) => {
  const [hasEntered, setHasEntered] = useState<boolean>(false);

  if (!hasEntered) {
    return <FounderEntryAnimation onComplete={() => setHasEntered(true)} />;
  }

  return <FounderCenter onBack={onBack} />;
};
