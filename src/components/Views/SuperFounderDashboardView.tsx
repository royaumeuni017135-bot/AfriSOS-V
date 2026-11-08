import React from 'react';
import { FounderStandalonePage } from '../founder/FounderStandalonePage';
import { FounderTab } from '../founder/founderTypes';

interface SuperFounderDashboardViewProps {
  onBack: () => void;
  initialTab?: FounderTab;
  initialDeploymentTab?: 'preview' | 'modules' | 'countries' | 'fonts' | 'audit';
  targetFeedbackId?: string | null;
  skipAnimation?: boolean;
  appOnly?: boolean;
}

export const SuperFounderDashboardView: React.FC<SuperFounderDashboardViewProps> = ({ 
  onBack,
  initialTab,
  initialDeploymentTab,
  targetFeedbackId,
  skipAnimation = false,
  appOnly = false
}) => {
  return (
    <FounderStandalonePage 
      onBack={onBack}
      initialTab={initialTab}
      initialDeploymentTab={initialDeploymentTab}
      targetFeedbackId={targetFeedbackId}
      skipAnimation={skipAnimation}
      appOnly={appOnly}
    />
  );
};
