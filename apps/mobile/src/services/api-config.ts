import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { configuredChannel } from '../domain/channel.ts';

/**
 * Host of the computer that serves the app. On a phone, 127.0.0.1 would point to the phone
 * itself, so the API defaults to the same host the app was opened from.
 */
function serverHost(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hostname) {
    return window.location.hostname;
  }
  const hostUri = Constants.expoConfig?.hostUri;
  return hostUri ? hostUri.split(':')[0] : '127.0.0.1';
}

/** Main FastAPI server (`npm run api:serve`, port 8000), unless EXPO_PUBLIC_VIGIA_API_URL says otherwise. */
export function defaultApiUrl(): string {
  if (configuredChannel() === 'publico') return process.env.EXPO_PUBLIC_VIGIA_API_URL || '';
  return process.env.EXPO_PUBLIC_VIGIA_API_URL || 'http://' + serverHost() + ':8000';
}
