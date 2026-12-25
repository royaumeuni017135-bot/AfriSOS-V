import React from 'react';
import { CityPreset } from '../../types';
import { InboxView } from './InboxView';

interface NotificationsViewProps {
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigate?: (target: 'sos' | 'alerts' | 'map' | 'trip-protection' | 'family' | 'publication' | 'communications' | 'missing-persons' | 'lost-found', params?: any) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = (props) => {
  return <InboxView {...props} />;
};
