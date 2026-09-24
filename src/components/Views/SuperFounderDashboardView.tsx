import React, { useState } from 'react';
import { FounderCenter } from '../founder/FounderCenter';
import { FounderEntryAnimation } from '../founder/FounderEntryAnimation';
import { FounderTab } from '../founder/founderTypes';

interface SuperFounderDashboardViewProps {
  onBack: () => void;
  initialTab?: FounderTab;
  initialDeploymentTab?: 'preview' | 'modules' | 'countries' | 'fonts' | 'audit';
  skipAnimation?: boolean;
  appOnly?: boolean;
}

export const SuperFounderDashboardView: React.FC<SuperFounderDashboardViewProps> = ({ 
  onBack,
  initialTab,
  initialDeploymentTab,
  skipAnimation = false,
  appOnly = false
}) => {
  const [hasEntered, setHasEntered] = useState<boolean>(skipAnimation);

  if (!hasEntered && !skipAnimation) {
    return <FounderEntryAnimation onComplete={() => setHasEntered(true)} />;
  }

  return (
    <FounderCenter 
      onBack={onBack} 
      initialTab={initialTab}
      initialDeploymentTab={initialDeploymentTab}
      appOnly={appOnly}
    />
  );
};
