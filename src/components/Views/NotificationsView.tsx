import React from 'react';
import { CityPreset } from '../../types';
import { InboxView, NotificationContextTarget } from './InboxView';

interface NotificationsViewProps {
  selectedCity: CityPreset;
  onBack: () => void;
  onNavigate?: (target: NotificationContextTarget, params?: any) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = (props) => {
  return <InboxView {...props} />;
};
