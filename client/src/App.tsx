import React, { useState } from 'react';
import { AlertOverlay } from './components/AlertOverlay';
import { AppShell } from './components/AppShell';
import { SplashScreen } from './components/SplashScreen';
import { AuthProvider } from './context/AuthContext';
import { LiveSafetyProvider } from './context/LiveSafetyContext';
import { AdminScreen } from './screens/AdminScreen';
import { AuthScreen } from './screens/AuthScreen';
import { HazardDetailScreen } from './screens/HazardDetailScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MapScreen } from './screens/MapScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { ReportScreen } from './screens/ReportScreen';
import type { AppScreen } from './types';

function MainApp() {
  const [showSplash, setShowSplash] = useState(true);
  const [screen, setScreen] = useState<AppScreen>('home');
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('home');
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(null);

  const openHazard = (hazardId: string) => {
    setPreviousScreen(screen === 'detail' ? 'map' : screen);
    setSelectedHazardId(hazardId);
    setScreen('detail');
  };

  return (
    <>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <AlertOverlay onViewHazard={openHazard} />
      <AppShell screen={screen} onNavigate={setScreen}>
        {screen === 'home' && (
          <HomeScreen onNavigate={setScreen} onSelectHazard={openHazard} />
        )}
        {screen === 'map' && (
          <MapScreen onNavigate={setScreen} onSelectHazard={openHazard} />
        )}
        {screen === 'report' && (
          <ReportScreen onNavigate={setScreen} onCreated={openHazard} />
        )}
        {screen === 'detail' && selectedHazardId && (
          <HazardDetailScreen
            hazardId={selectedHazardId}
            onBack={() => setScreen(previousScreen)}
            onSelectHazard={openHazard}
            onNavigate={setScreen}
          />
        )}
        {screen === 'notifications' && (
          <NotificationsScreen onNavigate={setScreen} onSelectHazard={openHazard} />
        )}
        {screen === 'profile' && (
          <ProfileScreen onNavigate={setScreen} onSelectHazard={openHazard} />
        )}
        {screen === 'admin' && (
          <AdminScreen onNavigate={setScreen} onSelectHazard={openHazard} />
        )}
        {screen === 'auth' && (
          <AuthScreen
            onSuccess={() => setScreen('home')}
            onCancel={() => setScreen('home')}
          />
        )}
      </AppShell>
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <LiveSafetyProvider>
        <MainApp />
      </LiveSafetyProvider>
    </AuthProvider>
  );
}

export default App;
