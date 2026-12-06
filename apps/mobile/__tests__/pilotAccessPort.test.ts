const mockSignIn = jest.fn();
const mockStore = new Map<string, string>();

jest.mock('react-native-url-polyfill/auto', () => ({}));
jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { signInWithPassword: mockSignIn } }),
  isAuthRetryableFetchError: (error: unknown) => (error as { retryable?: boolean } | null)?.retryable === true,
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemAsync: async (key: string) => mockStore.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => { mockStore.set(key, value); },
  },
}));

import { accessFromAppMetadata, createPilotAccess } from '../src/platform/pilotAccess';

const MUM_ID = '0b9f3c58-6d1e-4e55-9a51-2f7d0f2c1a11';
const DRIVER_ID = 'dadf420f-8ef9-40f1-9e88-07ac2f623f0e';

function user(id: string, email: string, app_metadata: Record<string, unknown>) {
  return { data: { user: { id, email, app_metadata } }, error: null };
}

beforeEach(() => {
  mockSignIn.mockReset();
  mockStore.clear();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://qtkbwtxyedmhraavukfk.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
});

test('access comes only from the admin-set app_metadata flags', () => {
  expect(accessFromAppMetadata({ logm8_access: 'full' })).toBe('full');
  expect(accessFromAppMetadata({ logm8_access: 'trial' })).toBe('trial');
  expect(accessFromAppMetadata({ logm8_trial: true })).toBe('trial');
  expect(accessFromAppMetadata({ logm8_access: 'admin' })).toBeNull();
  expect(accessFromAppMetadata({ provider: 'email' })).toBeNull();
  expect(accessFromAppMetadata(undefined)).toBeNull();
});

test('a full-version account such as mum signs in and stays enrolled offline', async () => {
  mockSignIn.mockResolvedValue(user(MUM_ID, 'mum@logm8.example', { logm8_access: 'full' }));
  const port = createPilotAccess()!;
  expect(await port.signIn('mum', 'pw')).toEqual({ id: MUM_ID, username: 'mum', access: 'full' });
  expect(mockSignIn).toHaveBeenCalledWith({ email: 'mum@logm8.example', password: 'pw' });
  expect(await port.loadAccount()).toEqual({ id: MUM_ID, username: 'mum', access: 'full' });
  expect([...mockStore.values()].join()).not.toContain('pw');
});

test('existing driver trial accounts still sign in as trial', async () => {
  mockSignIn.mockResolvedValue(user(DRIVER_ID, 'driver01@logm8.example', { logm8_trial: true }));
  expect(await createPilotAccess()!.signIn('driver01', 'pw')).toEqual({ id: DRIVER_ID, username: 'driver01', access: 'trial' });
});

test('an Auth user without an admin-set access flag is refused', async () => {
  mockSignIn.mockResolvedValue(user(MUM_ID, 'stranger@logm8.example', { provider: 'email' }));
  const port = createPilotAccess()!;
  expect(await port.signIn('stranger', 'pw')).toBeNull();
  expect(await port.loadAccount()).toBeNull();
});

test('malformed usernames never reach Supabase', async () => {
  const port = createPilotAccess()!;
  for (const name of ['', 'a', 'Mum', 'mum@x.com', '1mum', 'mum mum']) expect(await port.signIn(name, 'pw')).toBeNull();
  expect(mockSignIn).not.toHaveBeenCalled();
});

test('a wrong password is refused and network failures are raised for retry', async () => {
  const port = createPilotAccess()!;
  mockSignIn.mockResolvedValueOnce({ data: { user: null }, error: { status: 400 } });
  expect(await port.signIn('mum', 'wrong')).toBeNull();
  mockSignIn.mockResolvedValueOnce({ data: { user: null }, error: { retryable: true } });
  await expect(port.signIn('mum', 'pw')).rejects.toBeTruthy();
});

test('enrolments saved before access levels existed load as trial', async () => {
  mockStore.set('logm8.trial.account.qtkbwtxyedmhraavukfk.supabase.co', JSON.stringify({ id: DRIVER_ID, username: 'driver03' }));
  expect(await createPilotAccess()!.loadAccount()).toEqual({ id: DRIVER_ID, username: 'driver03', access: 'trial' });
});

test('no Supabase configuration means no sign-in port', () => {
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  expect(createPilotAccess()).toBeNull();
});
