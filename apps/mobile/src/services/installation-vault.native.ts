import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { installationStorageKey, isInstallationCredential } from '../domain/installations.ts';
import type { CredentialVault } from './installation-repository';

export function installationVault(apiUrl: string): CredentialVault {
  const key = installationStorageKey(apiUrl), marker = key + '.marker';
  async function prepare() {
    if (!await SecureStore.isAvailableAsync()) throw new Error('El almacenamiento seguro no está disponible.');
    if (!await AsyncStorage.getItem(marker)) {
      // Keychain can survive iOS reinstall; the local marker cannot restore an old identity by itself.
      await SecureStore.deleteItemAsync(key);
      await AsyncStorage.setItem(marker, '1');
    }
  }
  return {
    async load() {
      await prepare();
      const raw = await SecureStore.getItemAsync(key);
      if (!raw) return null;
      const value = JSON.parse(raw);
      if (!isInstallationCredential(value?.current) || (value.pending !== undefined && !isInstallationCredential(value.pending))) {
        throw new Error('La credencial guardada no es válida.');
      }
      return value;
    },
    async save(value) {
      await prepare();
      await SecureStore.setItemAsync(key, JSON.stringify(value), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    },
    async remove() { await SecureStore.deleteItemAsync(key); },
  };
}
