import { fireEvent, render, screen } from '@testing-library/react-native';
import { RevenueCatTestPanel } from '../src/components/RevenueCatTestPanel';
import type { BillingPort } from '../modules/logm8-billing/src';

function fakeBilling(purchase: BillingPort['purchase']): BillingPort {
  return {
    configure: async () => undefined,
    customerInfo: async () => ({ pro: false, products: [] }),
    packages: async () => [{ id: '$rc_monthly', title: 'Monthly', price: '$12.00' }],
    purchase,
    restore: async () => 'inactive',
    presentPaywall: async () => 'cancelled',
    presentCustomerCenter: async () => 'closed',
  };
}

test('shows the store price and confirms access after a successful simulated purchase', async () => {
  await render(<RevenueCatTestPanel billing={fakeBilling(async (id) => id === '$rc_monthly' ? 'active' : 'inactive')} apiKey="test_fixture" accountId={null} />);
  expect(screen.getByText(/simulated purchases/i)).toBeOnTheScreen();
  await fireEvent.press(await screen.findByRole('button', { name: 'Monthly · $12.00' }));
  expect(await screen.findByText('Pro access is active.')).toBeOnTheScreen();
});

test('keeps access inactive when the transaction is still pending', async () => {
  await render(<RevenueCatTestPanel billing={fakeBilling(async () => 'pending')} apiKey="test_fixture" accountId={null} />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Monthly · $12.00' }));
  expect(await screen.findByText(/purchase is pending/i)).toBeOnTheScreen();
  expect(screen.queryByText('Pro access is active.')).toBeNull();
});
