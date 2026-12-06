// Creates or updates one named LogM8 login and proves it can sign in with the publishable key.
// Usage (private shell only, never commit the values):
//   SUPABASE_URL=… SUPABASE_SECRET_KEY=sb_secret_… SUPABASE_PUBLISHABLE_KEY=sb_publishable_… \
//   LOGM8_USERNAME=mum LOGM8_ACCESS=full LOGM8_PASSWORD=… node --no-warnings scripts/provision-account.mts
import { createClient } from '@supabase/supabase-js';

const projectUrl = process.env.SUPABASE_URL;
const adminKey = process.env.SUPABASE_SECRET_KEY;
const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const username = process.env.LOGM8_USERNAME ?? '';
const access = process.env.LOGM8_ACCESS ?? '';
const password = process.env.LOGM8_PASSWORD ?? '';

if (!projectUrl || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(projectUrl)
  || !adminKey?.startsWith('sb_secret_') || !publicKey?.startsWith('sb_publishable_')) {
  throw new Error('Set SUPABASE_URL, SUPABASE_SECRET_KEY and SUPABASE_PUBLISHABLE_KEY in the private provisioning environment.');
}
// Must match the app's username rule in src/platform/pilotAccess.ts.
if (!/^[a-z][a-z0-9_-]{1,31}$/.test(username)) throw new Error('LOGM8_USERNAME must be 2–32 lowercase letters, digits, - or _, starting with a letter.');
if (access !== 'full' && access !== 'trial') throw new Error('LOGM8_ACCESS must be "full" or "trial".');
if (password.length < 6) throw new Error('LOGM8_PASSWORD must be at least 6 characters (Supabase Auth minimum).');

const email = `${username}@logm8.example`;
// logm8_trial is kept for builds that predate logm8_access; a full account must not carry it.
const appMetadata = { logm8_access: access, logm8_trial: access === 'trial' };
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(projectUrl, adminKey, options);
const client = createClient(projectUrl, publicKey, options);

async function findUserId(): Promise<string | null> {
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not list users (${error.code ?? error.status ?? 'unknown error'}).`);
    const match = data.users.find((u) => u.email === email);
    if (match) return match.id;
    if (data.users.length < 1000) return null;
  }
}

const existingId = await findUserId();
if (existingId) {
  const { error } = await admin.auth.admin.updateUserById(existingId, { password, email_confirm: true, app_metadata: appMetadata });
  if (error) throw new Error(`Could not update ${username} (${error.code ?? error.status ?? 'unknown error'}).`);
  console.log(`Updated ${username}`);
} else {
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: appMetadata });
  if (error) throw new Error(`Could not create ${username} (${error.code ?? error.status ?? 'unknown error'}).`);
  console.log(`Created ${username}`);
}

const result = await client.auth.signInWithPassword({ email, password });
const user = result.data.user;
if (result.error || user?.email !== email || user.app_metadata.logm8_access !== access) {
  throw new Error(`Could not verify ${username} (${result.error?.code ?? 'access metadata mismatch'}).`);
}
await client.auth.signOut();
console.log(`Verified ${username} signs in with ${access} access (user ${user.id}).`);
