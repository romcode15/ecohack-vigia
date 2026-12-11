import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { installationStorageKey } from '../domain/installations.ts';
import { isReportCredential } from '../domain/report-receipts.ts';
import type { ReportVault } from './report-receipt-vault';

export function reportReceiptVault(apiUrl: string): ReportVault {
  const key = installationStorageKey(apiUrl) + '.reports', marker = key + '.marker';
  async function prepare() {
    if (!await SecureStore.isAvailableAsync()) throw new Error('No está disponible el almacenamiento seguro del comprobante.');
    if (!await AsyncStorage.getItem(marker)) {
      await SecureStore.deleteItemAsync(key);
      await AsyncStorage.setItem(marker, '1');
    }
  }
  return {
    async load() { await prepare(); const token = await SecureStore.getItemAsync(key);
      if (token && !isReportCredential(token)) throw new Error('El comprobante guardado no es válido.'); return token; },
    async save(token) { if (!isReportCredential(token)) throw new Error('El comprobante no es válido.');
      await prepare(); await SecureStore.setItemAsync(key, token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }); },
    async remove() { await SecureStore.deleteItemAsync(key); },
  };
}
