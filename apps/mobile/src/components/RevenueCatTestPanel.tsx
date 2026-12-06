import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { BillingPackage, BillingPort, BillingResult } from '../../modules/logm8-billing/src';
import { common } from './theme';
import { Button } from './ui';

const messages: Record<BillingResult, string> = {
  active: 'Purchase access verified.',
  inactive: 'Pro access is inactive for this account.',
  cancelled: 'Purchase cancelled.',
  pending: 'Purchase is pending. Refresh access after it completes.',
  closed: 'Subscription management closed.',
  unavailable: 'RevenueCat could not complete the request. Check the Test Store setup and try again.',
};

export function RevenueCatTestPanel({ billing, apiKey, accountId }: { billing: BillingPort; apiKey: string; accountId: string | null }) {
  const [pro, setPro] = useState<boolean | null>(null);
  const [packages, setPackages] = useState<BillingPackage[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const inProgress = useRef(false);

  async function run(action: () => Promise<BillingResult | undefined>) {
    if (inProgress.current) return;
    inProgress.current = true;
    setBusy(true);
    setStatus('');
    try {
      const result = await action();
      if (result === 'active' || result === 'inactive') setPro(result === 'active');
      if (result) setStatus(messages[result]);
    } catch {
      setStatus(messages.unavailable);
    } finally {
      inProgress.current = false;
      setBusy(false);
    }
  }

  function refresh() {
    return run(async () => {
      await billing.configure(apiKey, accountId);
      setPro((await billing.customerInfo()).pro);
      const options = await billing.packages();
      setPackages(options);
      if (!options.length) setStatus('The current offering has no Test Store packages.');
    });
  }

  useEffect(() => { void refresh(); }, [billing, apiKey, accountId]);

  return (
    <View style={common.card}>
      <Text style={common.h2} accessibilityRole="header">RevenueCat Test Store</Text>
      <Text style={common.muted}>Simulated purchases for testing. The Test Store does not charge you.</Text>
      <Text style={common.text}>{pro === null ? 'Pro access has not been checked.' : pro ? 'Pro access is active.' : 'Pro access is inactive.'}</Text>
      <Button title="Refresh access" tone="ghost" onPress={() => void refresh()} disabled={busy} />
      <Button title="Show test paywall" onPress={() => void run(() => billing.presentPaywall())} disabled={busy || pro === null} />
      {!pro ? packages.map((option) => (
        <Button key={option.id} title={`${option.title} · ${option.price}`} tone="ghost" onPress={() => void run(() => billing.purchase(option.id))} disabled={busy} />
      )) : null}
      <Button title="Restore purchases" tone="ghost" onPress={() => void run(() => billing.restore())} disabled={busy || pro === null} />
      <Button title="Open Customer Center" tone="ghost" disabled={busy || pro === null} onPress={() => void run(async () => {
        const result = await billing.presentCustomerCenter();
        setPro((await billing.customerInfo()).pro);
        return result;
      })} />
      {status ? <Text style={common.muted} accessibilityLiveRegion="polite">{status}</Text> : null}
    </View>
  );
}
