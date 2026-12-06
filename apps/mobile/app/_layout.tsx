// Importing the location platform module registers the background task before the app renders.
import '../src/platform/location';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { DrivingLock } from '../src/components/DrivingLock';
import { colors } from '../src/components/theme';
import { AppProvider, useSnapshot } from '../src/state/AppProvider';
import { createProductionController } from '../src/state/bootstrap';
import { PilotAccess, usePilotAccount } from '../src/state/PilotAccess';
import { createBiometrics } from '../src/platform/biometrics';
import { createPilotAccess } from '../src/platform/pilotAccess';

function Gate() {
  const snap = useSnapshot();
  const trial = usePilotAccount()?.access === 'trial';
  // Above 10 km/h no interactive UI is rendered anywhere in the app (SPEC §5).
  if (snap.ready && snap.profile && !snap.interactionAllowed) return <DrivingLock snap={snap} />;
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: colors.card }, headerTintColor: colors.text, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="index" options={{ title: trial ? 'LogM8 Trial' : 'LogM8' }} />
      <Stack.Screen name="onboarding" options={{ title: trial ? 'Welcome to LogM8 Trial' : 'Welcome to LogM8', headerBackVisible: false }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="history" options={{ title: 'History' }} />
      <Stack.Screen name="capture" options={{ title: 'Check a diary page' }} />
      <Stack.Screen name="sheet-result" options={{ title: 'Diary page check' }} />
    </Stack>
  );
}

function DriverApp() {
  const pilot = usePilotAccount();
  const create = useCallback(() => createProductionController(pilot?.id), [pilot?.id]);
  return (
    <AppProvider create={create}>
      <StatusBar style="light" />
      <Gate />
    </AppProvider>
  );
}

function PilotApp() {
  const [access] = useState(createPilotAccess);
  const [biometrics] = useState(createBiometrics);
  return (
    <PilotAccess port={access} biometrics={biometrics}>
      <DriverApp />
    </PilotAccess>
  );
}

export default function RootLayout() {
  return process.env.EXPO_PUBLIC_LOGM8_PILOT === 'true' ? <PilotApp /> : <DriverApp />;
}
