import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Switch, Text } from 'react-native';
import { PilotAccess, useBiometricLock, usePilotAccount, type BiometricPort, type PilotAccessPort, type PilotAccount } from '../src/state/PilotAccess';

const mum: PilotAccount = { id: 'f42a60c1-0839-4839-aebb-e367007a90a8', username: 'mum', access: 'full' };

function DriverApp() {
  const pilot = usePilotAccount();
  const lock = useBiometricLock();
  return (
    <>
      <Text>{pilot ? `Driver app for ${pilot.username}` : 'Driver app'}</Text>
      {lock ? <Switch accessibilityLabel="Biometric lock" value={lock.enabled} onValueChange={(next) => void lock.setEnabled(next)} /> : null}
    </>
  );
}

type FakeBiometrics = BiometricPort & { pref: boolean | null };

/** Defaults to a phone with fingerprint enrolled and the lock already turned on. */
function biometrics(overrides: Partial<BiometricPort> = {}): FakeBiometrics {
  const port: FakeBiometrics = {
    pref: true,
    available: jest.fn(async () => true),
    authenticate: jest.fn(async () => true),
    preference: jest.fn(async (): Promise<boolean | null> => port.pref),
    setEnabled: jest.fn(async (value: boolean) => { port.pref = value; }),
    ...overrides,
  };
  return port;
}

const enrolled = (signIn: PilotAccessPort['signIn'] = async () => null): PilotAccessPort => ({ loadAccount: async () => mum, signIn });

test('an enrolled account opens only after a successful fingerprint or face unlock', async () => {
  const bio = biometrics({ authenticate: jest.fn(async () => false) });
  await render(<PilotAccess port={enrolled()} biometrics={bio}><DriverApp /></PilotAccess>);

  expect(await screen.findByText(/not unlocked/i)).toBeOnTheScreen();
  expect(bio.authenticate).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/driver app/i)).toBeNull();

  (bio.authenticate as jest.Mock).mockResolvedValueOnce(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
});

test('the unlock prompt appears automatically when the app opens', async () => {
  const bio = biometrics();
  await render(<PilotAccess port={enrolled()} biometrics={bio}><DriverApp /></PilotAccess>);
  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
  expect(bio.authenticate).toHaveBeenCalledWith('Unlock LogM8');
});

test('a phone without enrolled biometrics opens the enrolled account directly', async () => {
  const bio = biometrics({ available: jest.fn(async () => false) });
  await render(<PilotAccess port={enrolled()} biometrics={bio}><DriverApp /></PilotAccess>);
  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
  expect(bio.authenticate).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Biometric lock')).toBeNull();
});

test('a driver who turned the lock off is not asked to unlock', async () => {
  const bio = biometrics();
  bio.pref = false;
  await render(<PilotAccess port={enrolled()} biometrics={bio}><DriverApp /></PilotAccess>);
  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
  expect(bio.authenticate).not.toHaveBeenCalled();
});

test('a failed unlock can fall back to the password sign-in', async () => {
  const bio = biometrics({ authenticate: jest.fn(async () => false) });
  const signIn = jest.fn(async (username: string, password: string) => (username === 'mum' && password === 'pw' ? mum : null));
  await render(<PilotAccess port={enrolled(signIn)} biometrics={bio}><DriverApp /></PilotAccess>);

  await fireEvent.press(await screen.findByRole('button', { name: 'Sign in with password instead' }));
  expect(screen.getByLabelText('Trial username').props.value).toBe('mum');
  await fireEvent.changeText(screen.getByLabelText('Trial password'), 'pw');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
});

test('turning the lock off in Settings needs a successful unlock', async () => {
  const bio = biometrics();
  await render(<PilotAccess port={enrolled()} biometrics={bio}><DriverApp /></PilotAccess>);
  const toggle = await screen.findByLabelText('Biometric lock');

  (bio.authenticate as jest.Mock).mockResolvedValueOnce(false);
  await act(async () => { fireEvent(toggle, 'valueChange', false); });
  expect(bio.setEnabled).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Biometric lock').props.value).toBe(true);

  await act(async () => { fireEvent(screen.getByLabelText('Biometric lock'), 'valueChange', false); });
  expect(bio.setEnabled).toHaveBeenCalledWith(false);
  expect(screen.getByLabelText('Biometric lock').props.value).toBe(false);
});

const signInMum: PilotAccessPort = {
  loadAccount: async () => null,
  signIn: async (username, password) => (username === 'mum' && password === 'pw' ? mum : null),
};

async function signInWithPassword() {
  await fireEvent.changeText(await screen.findByLabelText('Trial username'), 'mum');
  await fireEvent.changeText(screen.getByLabelText('Trial password'), 'pw');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
}

test('after the first password sign-in the driver is asked once, and Turn on confirms the fingerprint', async () => {
  const bio = biometrics();
  bio.pref = null;
  await render(<PilotAccess port={signInMum} biometrics={bio}><DriverApp /></PilotAccess>);
  await signInWithPassword();

  expect(await screen.findByText('Unlock with fingerprint or face?')).toBeOnTheScreen();
  expect(screen.queryByText(/driver app/i)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));

  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
  expect(bio.authenticate).toHaveBeenCalledWith('Confirm fingerprint or face unlock');
  expect(bio.setEnabled).toHaveBeenCalledWith(true);
  expect(screen.getByLabelText('Biometric lock').props.value).toBe(true);
});

test('a failed fingerprint keeps the question open until it is confirmed or declined', async () => {
  const bio = biometrics({ authenticate: jest.fn(async () => false) });
  bio.pref = null;
  await render(<PilotAccess port={signInMum} biometrics={bio}><DriverApp /></PilotAccess>);
  await signInWithPassword();
  await fireEvent.press(await screen.findByRole('button', { name: 'Turn on' }));

  expect(await screen.findByText(/was not confirmed/i)).toBeOnTheScreen();
  expect(bio.setEnabled).not.toHaveBeenCalled();
  expect(screen.queryByText(/driver app/i)).toBeNull();
});

test('Not now opens the app without the lock and is remembered', async () => {
  const bio = biometrics();
  bio.pref = null;
  await render(<PilotAccess port={signInMum} biometrics={bio}><DriverApp /></PilotAccess>);
  await signInWithPassword();
  await fireEvent.press(await screen.findByRole('button', { name: 'Not now' }));

  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
  expect(bio.authenticate).not.toHaveBeenCalled();
  expect(bio.setEnabled).toHaveBeenCalledWith(false);
  expect(screen.getByLabelText('Biometric lock').props.value).toBe(false);
});

test('a phone without fingerprint or face is never asked', async () => {
  const bio = biometrics({ available: jest.fn(async () => false) });
  bio.pref = null;
  await render(<PilotAccess port={signInMum} biometrics={bio}><DriverApp /></PilotAccess>);
  await signInWithPassword();
  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
  expect(screen.queryByText('Unlock with fingerprint or face?')).toBeNull();
});

test('an enrolled account that was never asked opens without a lock', async () => {
  const bio = biometrics();
  bio.pref = null;
  await render(<PilotAccess port={enrolled()} biometrics={bio}><DriverApp /></PilotAccess>);
  expect(await screen.findByText('Driver app for mum')).toBeOnTheScreen();
  expect(bio.authenticate).not.toHaveBeenCalled();
});

test('turning the lock on in Settings needs a successful unlock', async () => {
  const bio = biometrics({ authenticate: jest.fn(async () => false) });
  bio.pref = false;
  await render(<PilotAccess port={enrolled()} biometrics={bio}><DriverApp /></PilotAccess>);
  await act(async () => { fireEvent(await screen.findByLabelText('Biometric lock'), 'valueChange', true); });
  expect(bio.setEnabled).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Biometric lock').props.value).toBe(false);
});
