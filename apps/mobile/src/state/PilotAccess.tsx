import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, common } from '../components/theme';
import { Button, Disclaimer, Field, ScreenScroll, TrialNotice } from '../components/ui';

/** `trial` accounts see the field-trial notices. `full` accounts get the full version without trial labelling. */
export type PilotAccessLevel = 'trial' | 'full';

export interface PilotAccount {
  id: string;
  username: string;
  access: PilotAccessLevel;
}

export interface PilotAccessPort {
  loadAccount(): Promise<PilotAccount | null>;
  signIn(username: string, password: string): Promise<PilotAccount | null>;
}

/** Device biometrics (fingerprint / face, with the device PIN as fallback) guarding an enrolled account. */
export interface BiometricPort {
  available(): Promise<boolean>;
  authenticate(promptMessage: string): Promise<boolean>;
  /** true = on, false = turned off, null = the driver has not been asked yet. */
  preference(): Promise<boolean | null>;
  setEnabled(enabled: boolean): Promise<void>;
}

export interface BiometricLockControl {
  enabled: boolean;
  /** Either change needs a successful unlock first. Returns whether the change was made. */
  setEnabled(enabled: boolean): Promise<boolean>;
}

const UNLOCK_PROMPT = 'Unlock LogM8';

const PilotAccountContext = createContext<PilotAccount | null>(null);
const BiometricLockContext = createContext<BiometricLockControl | null>(null);

export function usePilotAccount(): PilotAccount | null {
  return useContext(PilotAccountContext);
}

/** Null when the device has no enrolled biometrics or the build has no sign-in. */
export function useBiometricLock(): BiometricLockControl | null {
  return useContext(BiometricLockContext);
}

async function safely<T>(task: () => Promise<T>, fallback: T): Promise<T> {
  try { return await task(); } catch { return fallback; }
}

export function PilotAccess({ port, biometrics = null, children }: { port: PilotAccessPort | null; biometrics?: BiometricPort | null; children: ReactNode }) {
  const [account, setAccount] = useState<PilotAccount | null>(null);
  const [locked, setLocked] = useState<PilotAccount | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricAsked, setBiometricAsked] = useState(true);
  const [offerBiometric, setOfferBiometric] = useState<PilotAccount | null>(null);
  const [loading, setLoading] = useState(Boolean(port));
  const [busy, setBusy] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const prompted = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const available = biometrics ? await safely(() => biometrics.available(), false) : false;
      const preference = available && biometrics ? await safely(() => biometrics.preference(), null) : null;
      const enabled = preference === true;
      const savedAccount = port ? await port.loadAccount() : null;
      if (!active) return;
      setBiometricAvailable(available);
      setBiometricEnabled(enabled);
      setBiometricAsked(preference !== null);
      // The lock applies when the app starts, before the driver's log opens. It does not re-lock on resume so
      // countdowns and warnings stay visible during a shift.
      if (savedAccount && enabled) setLocked(savedAccount);
      else setAccount(savedAccount);
      setLoading(false);
    })().catch(() => {
      if (!active) return;
      setError('LogM8 could not read the trial account on this device. Try signing in again.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [port, biometrics]);

  const unlock = useCallback(async () => {
    if (!biometrics || !locked || busy) return;
    setBusy(true);
    setError('');
    const ok = await safely(() => biometrics.authenticate(UNLOCK_PROMPT), false);
    setBusy(false);
    if (ok) {
      setAccount(locked);
      setLocked(null);
    } else {
      setError('Not unlocked. Try again, or sign in with your password.');
    }
  }, [biometrics, locked, busy]);

  useEffect(() => {
    if (locked && !prompted.current) {
      prompted.current = true;
      void unlock();
    }
  }, [locked, unlock]);

  async function signIn() {
    if (!port || busy || !username.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      const verified = await port.signIn(username.trim().toLowerCase(), password);
      if (verified) {
        setPassword('');
        setLocked(null);
        // Ask once, right after the first password sign-in, whether to use fingerprint or face from now on.
        if (biometricAvailable && !biometricAsked) setOfferBiometric(verified);
        else setAccount(verified);
      } else {
        setError('Check your trial username and password, then try again.');
      }
    } catch {
      setError('Could not complete sign-in. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const changeBiometric = useCallback(async (next: boolean) => {
    if (!biometrics) return false;
    const prompt = next ? 'Confirm fingerprint or face unlock' : 'Confirm to turn off fingerprint or face unlock';
    if (!(await safely(() => biometrics.authenticate(prompt), false))) return false;
    await safely(() => biometrics.setEnabled(next), undefined);
    setBiometricEnabled(next);
    setBiometricAsked(true);
    return true;
  }, [biometrics]);

  const lockControl = useMemo<BiometricLockControl | null>(() => {
    if (!biometrics || !biometricAvailable) return null;
    return { enabled: biometricEnabled, setEnabled: changeBiometric };
  }, [biometrics, biometricAvailable, biometricEnabled, changeBiometric]);

  async function answerOffer(turnOn: boolean) {
    if (!offerBiometric || busy) return;
    setBusy(true);
    setError('');
    if (turnOn && !(await changeBiometric(true))) {
      setBusy(false);
      setError('Fingerprint or face was not confirmed. Try again, or choose Not now.');
      return;
    }
    if (!turnOn) {
      await safely(() => biometrics?.setEnabled(false) ?? Promise.resolve(), undefined);
      setBiometricAsked(true);
    }
    setBusy(false);
    setAccount(offerBiometric);
    setOfferBiometric(null);
  }

  if (account) {
    return (
      <PilotAccountContext.Provider value={account}>
        <BiometricLockContext.Provider value={lockControl}>{children}</BiometricLockContext.Provider>
      </PilotAccountContext.Provider>
    );
  }

  if (offerBiometric) {
    return (
      <SafeAreaView style={common.screen} edges={['top']}>
        <ScreenScroll>
          <Text style={common.h1} accessibilityRole="header">Unlock with fingerprint or face?</Text>
          <View style={common.card} testID="biometric-offer">
            <Text style={common.text}>Next time LogM8 opens, use your fingerprint, face or phone PIN instead of your password. You can change this in Settings.</Text>
            {error ? <Text style={common.error} accessibilityRole="alert">{error}</Text> : null}
            <Button title={busy ? 'Waiting…' : 'Turn on'} onPress={() => void answerOffer(true)} disabled={busy} fullWidth />
            <Button title="Not now" tone="ghost" onPress={() => void answerOffer(false)} disabled={busy} />
          </View>
          <Disclaimer />
        </ScreenScroll>
      </SafeAreaView>
    );
  }

  const showUnlock = locked && !usePassword;
  return (
    <SafeAreaView style={common.screen} edges={['top']}>
      <ScreenScroll keyboardShouldPersistTaps="handled">
        <Text style={common.h1} accessibilityRole="header">{showUnlock ? 'Unlock LogM8' : 'LogM8 trial sign-in'}</Text>
        {showUnlock ? null : <TrialNotice />}
        {loading ? <ActivityIndicator color={colors.text} accessibilityLabel="Loading trial account" /> : showUnlock ? (
          <View style={common.card} testID="biometric-unlock">
            <Text style={common.text}>Signed in as {locked.username}. Use your fingerprint, face or phone PIN to open your log.</Text>
            {error ? <Text style={common.error} accessibilityRole="alert">{error}</Text> : null}
            <Button title={busy ? 'Waiting…' : 'Unlock'} onPress={() => void unlock()} disabled={busy} fullWidth />
            <Button title="Sign in with password instead" tone="link" onPress={() => { setError(''); setUsername(locked.username); setUsePassword(true); }} disabled={busy} />
          </View>
        ) : port ? (
          <View style={common.card}>
            <Field label="Trial username">
              <TextInput accessibilityLabel="Trial username" style={common.input} autoCapitalize="none" autoCorrect={false} autoComplete="username" value={username} onChangeText={setUsername} editable={!busy} />
            </Field>
            <Field label="Trial password">
              <TextInput accessibilityLabel="Trial password" style={common.input} secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} editable={!busy} onSubmitEditing={() => void signIn()} />
            </Field>
            {error ? <Text style={common.error} accessibilityRole="alert">{error}</Text> : null}
            <Button title={busy ? 'Signing in…' : 'Sign in'} onPress={() => void signIn()} disabled={busy || !username.trim() || !password} fullWidth />
            <Text style={common.muted}>Use the trial login you were given. First sign-in needs internet access.</Text>
            {locked ? <Button title="Use fingerprint or face instead" tone="link" onPress={() => { setError(''); setUsePassword(false); }} disabled={busy} /> : null}
          </View>
        ) : <Text style={common.error} accessibilityRole="alert">Trial sign-in is unavailable in this build. Contact the trial coordinator.</Text>}
        <Disclaimer />
      </ScreenScroll>
    </SafeAreaView>
  );
}
