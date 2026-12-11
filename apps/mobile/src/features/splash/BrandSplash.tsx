import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../../components/ui';
import { useOptionalVigia } from '../../state/AppProvider';
import { colors } from '../../theme';
import {
  SPLASH_ENTER_MS, SPLASH_EXIT_BG_MS, SPLASH_EXIT_MS, SPLASH_EXIT_SHIFT, SPLASH_EXIT_STAGGER_MS,
  SPLASH_MAX_MS, splashCanExit, splashMinimum,
} from './splash-timing';

export const SPLASH_LOGO_SIZE = 160;

const hexImage = require('../../../assets/images/brand-hex.png');
const waveImage = require('../../../assets/images/brand-wave.png');
const native = Platform.OS !== 'web';
const appVersion = Constants.expoConfig?.version ?? '';
// Separación entre el centro del logo y el nombre: los pulsos se apagan antes de llegar ahí.
const TITLE_GAP = 36;
const RIPPLE_MAX_SCALE = 1.5;

type Props = {
  /** Se llama cuando esta vista ya está pintada: momento seguro para ocultar la pantalla nativa (solo verde). */
  onShown?: () => void;
  /** Se llama al terminar la salida; el padre la desmonta. */
  onDone: () => void;
};

/**
 * Pantalla de carga minimalista.
 * Entrada: el logo y luego el nombre aparecen suaves sobre el verde de la pantalla nativa.
 * Salida: logo y nombre se deslizan un poco a la derecha mientras se desvanecen; después se funde el fondo.
 */
export function BrandSplash({ onShown, onDone }: Props) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const app = useOptionalVigia();
  const status = app?.load.status;

  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const logoIn = useRef(new Animated.Value(0)).current;
  const titleIn = useRef(new Animated.Value(0)).current;
  const logoOut = useRef(new Animated.Value(0)).current;
  const titleOut = useRef(new Animated.Value(0)).current;
  const bgOut = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0.5)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const rippleA = useRef(new Animated.Value(0)).current;
  const rippleB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const min = setTimeout(() => setMinElapsed(true), splashMinimum(reducedMotion));
    const max = setTimeout(() => setMaxElapsed(true), SPLASH_MAX_MS);
    return () => { clearTimeout(min); clearTimeout(max); };
  }, [reducedMotion]);

  // Entrada suave y, después, movimiento sutil en bucle.
  useEffect(() => {
    const softOut = Easing.out(Easing.cubic);
    const enter = Animated.parallel([
      Animated.timing(logoIn, { toValue: 1, duration: reducedMotion ? 250 : SPLASH_ENTER_MS, easing: softOut, useNativeDriver: native }),
      Animated.timing(titleIn, { toValue: 1, duration: reducedMotion ? 250 : SPLASH_ENTER_MS, delay: reducedMotion ? 0 : 280, easing: softOut, useNativeDriver: native }),
    ]);
    enter.start();
    if (reducedMotion) return () => enter.stop();

    const ease = Easing.inOut(Easing.sin);
    const loops: Animated.CompositeAnimation[] = [
      Animated.loop(Animated.sequence([
        Animated.timing(wave, { toValue: 1, duration: 750, easing: ease, useNativeDriver: native }),
        Animated.timing(wave, { toValue: 0, duration: 1500, easing: ease, useNativeDriver: native }),
        Animated.timing(wave, { toValue: 0.5, duration: 750, easing: ease, useNativeDriver: native }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 1200, easing: ease, useNativeDriver: native }),
        Animated.timing(breathe, { toValue: 0, duration: 1200, easing: ease, useNativeDriver: native }),
      ])),
      // Los pulsos empiezan cuando el logo ya apareció.
      ...[rippleA, rippleB].map((r, i) => Animated.sequence([
        Animated.delay(SPLASH_ENTER_MS + i * 1100),
        Animated.loop(Animated.timing(r, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: native })),
      ])),
    ];
    loops.forEach(l => l.start());
    return () => { enter.stop(); loops.forEach(l => l.stop()); };
  }, [reducedMotion, logoIn, titleIn, wave, breathe, rippleA, rippleB]);

  // Salida: logo primero y nombre después hacia la derecha; al final se funde el fondo.
  useEffect(() => {
    if (leaving || !splashCanExit({ minElapsed, maxElapsed, status })) return;
    setLeaving(true);
    const easeIn = Easing.in(Easing.cubic);
    const dur = reducedMotion ? 200 : SPLASH_EXIT_MS;
    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOut, { toValue: 1, duration: dur, easing: easeIn, useNativeDriver: native }),
        Animated.timing(titleOut, { toValue: 1, duration: dur, delay: reducedMotion ? 0 : SPLASH_EXIT_STAGGER_MS, easing: easeIn, useNativeDriver: native }),
      ]),
      Animated.timing(bgOut, { toValue: 1, duration: reducedMotion ? 150 : SPLASH_EXIT_BG_MS, easing: Easing.out(Easing.quad), useNativeDriver: native }),
    ]).start(() => onDone());
  }, [leaving, minElapsed, maxElapsed, status, reducedMotion, logoOut, titleOut, bgOut, onDone]);

  const shift = reducedMotion ? 0 : SPLASH_EXIT_SHIFT;
  const ripple = (value: Animated.Value) => ({
    opacity: value.interpolate({ inputRange: [0, 0.1, 0.6, 1], outputRange: [0, 0.3, 0.1, 0] }),
    transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, RIPPLE_MAX_SCALE] }) }],
  });
  const logoStyle = {
    opacity: Animated.multiply(logoIn, logoOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
    transform: [
      { translateX: logoOut.interpolate({ inputRange: [0, 1], outputRange: [0, shift] }) },
      { scale: Animated.multiply(
        logoIn.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 1 : 0.9, 1] }),
        breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }),
      ) },
    ],
  };
  const titleStyle = {
    opacity: Animated.multiply(titleIn, titleOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
    transform: [
      { translateX: titleOut.interpolate({ inputRange: [0, 1], outputRange: [0, shift] }) },
      { translateY: titleIn.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 0 : 10, 0] }) },
    ],
  };

  return (
    <Animated.View
      style={[styles.root, { opacity: bgOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
      pointerEvents={leaving ? 'none' : 'auto'}
      onLayout={() => onShown?.()}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Vigía. Cargando la información de tu zona."
      accessibilityViewIsModal
    >
      <StatusBar style="light" />

      <Animated.View style={[styles.logoBox, logoStyle]}>
        {!reducedMotion && <>
          <Animated.Image source={hexImage} style={[styles.layer, ripple(rippleA)]} />
          <Animated.Image source={hexImage} style={[styles.layer, ripple(rippleB)]} />
        </>}
        <Animated.Image source={hexImage} style={styles.layer} />
        <Animated.Image
          source={waveImage}
          style={[styles.layer, { transform: [{ translateX: wave.interpolate({ inputRange: [0, 1], outputRange: [-7, 7] }) }] }]}
        />
      </Animated.View>

      <Animated.Text style={[styles.title, titleStyle]} accessible={false}>Vigía</Animated.Text>

      {appVersion ? (
        <Animated.Text style={[styles.version, { bottom: insets.bottom + 24 }, titleStyle]} accessible={false}>
          Versión {appVersion}
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000, elevation: 1000,
    backgroundColor: colors.header, alignItems: 'center', justifyContent: 'center',
  },
  logoBox: { width: SPLASH_LOGO_SIZE, height: SPLASH_LOGO_SIZE },
  layer: { position: 'absolute', top: 0, left: 0, width: SPLASH_LOGO_SIZE, height: SPLASH_LOGO_SIZE },
  title: {
    position: 'absolute', left: 24, right: 24, top: '50%', marginTop: SPLASH_LOGO_SIZE / 2 + TITLE_GAP,
    textAlign: 'center', color: colors.onHeader, fontSize: 40, fontWeight: '700', letterSpacing: 1,
  },
  version: { position: 'absolute', left: 24, right: 24, textAlign: 'center', color: colors.brandSoft, fontSize: 13, letterSpacing: 0.5 },
});
