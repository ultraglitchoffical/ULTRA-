import React from 'react';
import { SocialProvider } from '../../src/context/SocialContext';
import { CommunityAuthProvider } from './context/CommunityAuthContext';
import { CommunityThemeProvider } from './context/CommunityThemeContext';
import { CommunityShell } from './components/CommunityShell';

export const App: React.FC = () => {
  return (
    <CommunityThemeProvider>
      <CommunityAuthProvider>
        <SocialProvider>
          <CommunityShell />
        </SocialProvider>
      </CommunityAuthProvider>
    </CommunityThemeProvider>
  );
};

export default App;
