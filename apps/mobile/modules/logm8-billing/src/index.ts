import { requireOptionalNativeModule } from 'expo';

export type BillingResult = 'active' | 'inactive' | 'cancelled' | 'pending' | 'closed' | 'unavailable';

export interface BillingPackage {
  id: string;
  title: string;
  price: string;
}

export interface BillingPort {
  configure(apiKey: string, accountId: string | null): Promise<void>;
  customerInfo(): Promise<{ pro: boolean; products: string[] }>;
  packages(): Promise<BillingPackage[]>;
  purchase(packageId: string): Promise<BillingResult>;
  restore(): Promise<BillingResult>;
  presentPaywall(): Promise<BillingResult>;
  presentCustomerCenter(): Promise<BillingResult>;
}

export function getNativeBilling(): BillingPort | null {
  return requireOptionalNativeModule<BillingPort>('LogM8Billing');
}
