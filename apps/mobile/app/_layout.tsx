import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BrandSplash } from '../src/features/splash/BrandSplash';
import { AppProvider } from '../src/state/AppProvider';
import { colors } from '../src/theme';
export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();
// Paso suave de la pantalla nativa a la animada (son idénticas en el primer cuadro).
SplashScreen.setOptions?.({ duration: 200, fade: true });

export default function RootLayout() {
  const [loaded, error] = useFonts({ SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf') });
  const [splashDone, setSplashDone] = useState(false);
  // La pantalla nativa se oculta cuando la animada ya está pintada; el temporizador es solo un respaldo.
  const hideNativeSplash = useCallback(() => { SplashScreen.hideAsync().catch(() => {}); }, []);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  useEffect(() => {
    if (!loaded && !error) return;
    const fallback = setTimeout(hideNativeSplash, 1500);
    return () => clearTimeout(fallback);
  }, [loaded, error, hideNativeSplash]);
  if (!loaded && !error) return null;
  return <SafeAreaProvider><AppProvider>
    <ThemeProvider value={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.background, primary: colors.brand } }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }}><Stack.Screen name="(tabs)" /></Stack>
      {!splashDone && <BrandSplash onShown={hideNativeSplash} onDone={finishSplash} />}
    </ThemeProvider>
  </AppProvider></SafeAreaProvider>;
}
