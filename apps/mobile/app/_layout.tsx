import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BrandSplash } from '../src/features/splash/BrandSplash';
import { AppProvider } from '../src/state/AppProvider';
import { AppearanceProvider, useAppearance } from '../src/state/AppearanceProvider';
import { InternalNoticesProvider } from '../src/state/InternalNoticesProvider';
import { InternalNoticeBanner } from '../src/components/InternalNoticeBanner';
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
  return <SafeAreaProvider><AppearanceProvider><AppProvider>
    <ThemedNavigation>
      <StatusBar style="light" />
      <InternalNoticesProvider enabled={splashDone}>
      <Stack screenOptions={{ headerShown: false }}><Stack.Screen name="(tabs)" /></Stack>
      <InternalNoticeBanner />
      {!splashDone && <BrandSplash onShown={hideNativeSplash} onDone={finishSplash} />}
      </InternalNoticesProvider>
    </ThemedNavigation>
  </AppProvider></AppearanceProvider></SafeAreaProvider>;
}

/** Tema de la navegación (fondo entre pantallas) según el modo claro u oscuro elegido. */
function ThemedNavigation({ children }: { children: ReactNode }) {
  const { dark } = useAppearance();
  const base = dark ? DarkTheme : DefaultTheme;
  return <ThemeProvider value={{ ...base, colors: { ...base.colors, background: colors.background, card: colors.paper,
    text: colors.ink, border: colors.line, primary: colors.brand } }}>{children}</ThemeProvider>;
}
