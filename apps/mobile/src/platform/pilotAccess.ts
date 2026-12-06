import 'react-native-url-polyfill/auto';
import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import type { PilotAccessLevel, PilotAccessPort, PilotAccount } from '../state/PilotAccess';

// Usernames map to `<username>@logm8.example` Auth emails. Access is granted only by admin-set app_metadata.
const USERNAME = /^[a-z][a-z0-9_-]{1,31}$/;
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the access level from admin-only app_metadata. Users cannot edit app_metadata themselves. */
export function accessFromAppMetadata(metadata: Record<string, unknown> | undefined): PilotAccessLevel | null {
  if (metadata?.logm8_access === 'full') return 'full';
  if (metadata?.logm8_access === 'trial' || metadata?.logm8_trial === true) return 'trial';
  return null;
}

export function createPilotAccess(): PilotAccessPort | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !key?.startsWith('sb_publishable_')) return null;

  const storageKey = `logm8.trial.account.${new URL(url).hostname}`;
  const client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  return {
    async loadAccount() {
      const stored = await Storage.getItemAsync(storageKey);
      if (!stored) return null;
      const value = JSON.parse(stored) as Partial<PilotAccount> | null;
      if (!value || typeof value.id !== 'string' || typeof value.username !== 'string'
        || !USER_ID.test(value.id) || !USERNAME.test(value.username)) return null;
      // Enrolments saved before access levels existed were all trial accounts.
      return { id: value.id, username: value.username, access: value.access === 'full' ? 'full' : 'trial' };
    },
    async signIn(username, password) {
      if (!USERNAME.test(username)) return null;
      const email = `${username}@logm8.example`;
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error && (isAuthRetryableFetchError(error) || error.status === 429)) throw error;
      const user = data.user;
      if (error || !user || user.email !== email || !USER_ID.test(user.id)) return null;
      const access = accessFromAppMetadata(user.app_metadata);
      if (!access) return null;

      // The trial is local-first. Persist only the enrolment, never the password or Supabase tokens.
      const account: PilotAccount = { id: user.id, username, access };
      await Storage.setItemAsync(storageKey, JSON.stringify(account));
      return account;
    },
  };
}
