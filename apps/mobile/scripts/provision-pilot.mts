import { randomInt } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const projectUrl = process.env.SUPABASE_URL;
const adminKey = process.env.SUPABASE_SECRET_KEY;
const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!projectUrl || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(projectUrl)
  || !adminKey?.startsWith('sb_secret_') || !publicKey?.startsWith('sb_publishable_')) {
  throw new Error('Set SUPABASE_URL, SUPABASE_SECRET_KEY and SUPABASE_PUBLISHABLE_KEY in the private provisioning environment.');
}

const projectRef = new URL(projectUrl).hostname.split('.')[0];
const outputDirectory = new URL('../../../.logm8-pilot/', import.meta.url);
const credentialsFile = new URL(`trial-accounts-${projectRef}.tsv`, outputDirectory);
const usernames = Array.from({ length: 10 }, (_, index) => `driver${String(index + 1).padStart(2, '0')}`);
const words = [
  'amber', 'anvil', 'apple', 'arrow', 'atlas', 'axle', 'beach', 'birch',
  'bison', 'blue', 'bolt', 'brick', 'brook', 'cabin', 'cactus', 'canyon',
  'cedar', 'chalk', 'cliff', 'clover', 'coast', 'comet', 'coral', 'crane',
  'creek', 'delta', 'dune', 'eagle', 'earth', 'elm', 'ember', 'fern',
  'flint', 'fog', 'fox', 'frost', 'gold', 'gum', 'harbor', 'hill',
  'iron', 'jade', 'lake', 'leaf', 'lime', 'maple', 'mint', 'moon',
  'north', 'oak', 'opal', 'orchid', 'palm', 'pearl', 'pine', 'plum',
  'quartz', 'rain', 'reef', 'ridge', 'river', 'rust', 'sand', 'spruce',
];

function newPassword() {
  const picks = Array.from({ length: 4 }, () => words[randomInt(words.length)]);
  return `${picks.join('-')}-${randomInt(100000, 1000000)}`;
}

// Save credentials before the first create so a partially completed run can resume without rotating passwords.
await mkdir(outputDirectory, { recursive: true, mode: 0o700 });
const contents = ['username\tpassword', ...usernames.map((username) => `${username}\t${newPassword()}`)].join('\n') + '\n';
try {
  await writeFile(credentialsFile, contents, { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
}
const rows = (await readFile(credentialsFile, 'utf8')).trimEnd().split('\n');
if (rows.shift() !== 'username\tpassword' || rows.length !== usernames.length) throw new Error('Invalid trial credential file.');
const accounts = rows.map((row, index) => {
  const [username, password, ...extra] = row.split('\t');
  if (username !== usernames[index] || !password || extra.length) throw new Error('Invalid trial credential row.');
  return { username, password, email: `${username}@logm8.example` };
});

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(projectUrl, adminKey, options);
const client = createClient(projectUrl, publicKey, options);
for (const { username, email, password } of accounts) {
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { logm8_trial: true },
  });
  if (error && error.code !== 'email_exists' && error.code !== 'user_already_exists') {
    throw new Error(`Could not create ${username} (${error.code ?? error.status ?? 'unknown error'}).`);
  }

  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error || result.data.user?.email !== email || result.data.user.app_metadata.logm8_trial !== true) {
    throw new Error(`Could not verify ${username} (${result.error?.code ?? 'trial metadata mismatch'}). Existing accounts were left intact.`);
  }
  console.log(`Verified ${username}`);
}
console.log(`Verified all ${accounts.length} trial logins. Credentials are saved to ${fileURLToPath(credentialsFile)}.`);
