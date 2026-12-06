import * as LocalAuthentication from 'expo-local-authentication';
import Storage from 'expo-sqlite/kv-store';
import type { BiometricPort } from '../state/PilotAccess';

const PREFERENCE_KEY = 'logm8.biometric-unlock';

/** Fingerprint / face unlock, with the device PIN or pattern as fallback. Off until the driver opts in. */
export function createBiometrics(): BiometricPort {
  return {
    async available() {
      const [hardware, enrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]);
      return hardware && enrolled;
    },
    async authenticate(promptMessage) {
      const result = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Cancel', disableDeviceFallback: false });
      return result.success;
    },
    async preference() {
      const value = await Storage.getItemAsync(PREFERENCE_KEY);
      return value === 'on' ? true : value === 'off' ? false : null;
    },
    async setEnabled(enabled) {
      await Storage.setItemAsync(PREFERENCE_KEY, enabled ? 'on' : 'off');
    },
  };
}
