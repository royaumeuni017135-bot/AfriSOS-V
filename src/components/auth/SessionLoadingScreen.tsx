import React from 'react';
import { SplashScreen, SplashScreenProps } from './SplashScreen';

export type SessionLoadingScreenProps = SplashScreenProps;

export const SessionLoadingScreen: React.FC<SessionLoadingScreenProps> = (props) => {
  return <SplashScreen {...props} />;
};

export default SessionLoadingScreen;
