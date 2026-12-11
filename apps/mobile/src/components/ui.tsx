import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Platform,
  Pressable, ScrollView, StyleSheet, Switch, Text, View, findNodeHandle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ComponentProps, ComponentRef, KeyboardEvent, ReactNode, RefObject } from 'react';
import { colors, fs, themed } from '../theme';
import { useAppearance } from '../state/AppearanceProvider';
import { useOptionalVigia } from '../state/AppProvider';

/** Announce important user-triggered outcomes without repeating periodic clock or poll updates. */
export function announceImportant(message: string) {
  if (!message) return;
  try { AccessibilityInfo.announceForAccessibility?.(message); } catch { /* noop outside native/web */ }
}

/** Respect OS reduced-motion preferences for map pan/zoom transitions. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then(value => {
      if (active) setReduced(Boolean(value));
    }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', value => {
      if (active) setReduced(Boolean(value));
    });
    return () => { active = false; sub?.remove?.(); };
  }, []);
  return reduced;
}

/** Header badge: says whether the screen shows synthetic examples or the Damas engine. */
function SourceBadge() {
  useAppearance();
  const app = useOptionalVigia();
  if (!app || app.dataMode === 'bundled') return <Tag text="DEMOSTRACIÓN" color={colors.onAccent} background={colors.accent} />;
  if (app.riskSource === 'operational') return <Tag text="RÍO DAMAS · PREVENCIÓN" color={colors.paper} background={colors.ink} />;
  if (app.riskSource === 'replay') return <Tag text="RÍO DAMAS · RECONSTRUCCIÓN" color={colors.paper} background={colors.ink} />;
  if (app.riskSource === 'demo-server') return <Tag text="DEMOSTRACIÓN · SERVIDOR" color={colors.onAccent} background={colors.accent} />;
  return null;
}

const brandHex = require('../../assets/images/brand-hex.png');
const brandWave = require('../../assets/images/brand-wave.png');

/** Botón del encabezado: luna para pasar a modo oscuro, sol para volver a modo claro. */
export function ThemeToggle() {
  const { dark, setAppearance } = useAppearance();
  const label = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
    onPress={() => { setAppearance({ theme: dark ? 'light' : 'dark' }); announceImportant(dark ? 'Modo claro.' : 'Modo oscuro.'); }}
    style={({ pressed }) => [s.themeToggle, pressed && { opacity: 0.7 }]}>
    {/* \uFE0E pide el símbolo como texto y no como emoji de color. */}
    <Text accessible={false} importantForAccessibility="no" style={s.themeToggleIcon}>{dark ? '\u2600\uFE0E' : '\u263E\uFE0E'}</Text>
  </Pressable>;
}

export function BrandBar({ sourceLabel }: { sourceLabel?: string }) {
  useAppearance();
  return <View style={s.brandBar}>
    <View style={s.brandTop}>
    <View accessible accessibilityLabel="Vigía, Santo Domingo de los Tsáchilas" style={{ flexShrink: 1 }}>
      <View style={s.brandRow}>
        <View style={s.brandLogo} accessible={false} importantForAccessibility="no">
          <Image source={brandHex} style={s.brandLogoLayer} />
          <Image source={brandWave} style={s.brandLogoLayer} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={s.brand}>VIGÍA<Text accessible={false} importantForAccessibility="no" style={s.brandDot}> ·</Text></Text>
          <Text style={s.region}>Santo Domingo de los Tsáchilas</Text>
        </View>
      </View>
    </View>
    <ThemeToggle />
    </View>
    <View style={{ flexDirection: 'row' }}>{sourceLabel ? <Tag text={sourceLabel} /> : <SourceBadge />}</View>
  </View>;
}

export function ScreenHeader({ eyebrow, title, description }: {
  eyebrow: string; title: string; description?: string;
}) {
  useAppearance();
  return <View style={{ gap: 7 }}>
    <Text style={s.eyebrow}>{eyebrow}</Text>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    {description ? <Text style={s.description}>{description}</Text> : null}
  </View>;
}

export function ScreenFootnote() {
  useAppearance();
  return <Text style={s.footnote}>Prototipo experimental · Las estimaciones no garantizan seguridad.</Text>;
}

export function ScreenFrame({ children, sourceLabel }: { children: ReactNode; sourceLabel?: string }) {
  useAppearance();
  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <BrandBar sourceLabel={sourceLabel} />
    <KeyboardAvoidingView style={s.body0} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {children}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function Screen({ children, eyebrow, title, description, sourceLabel, scrollRef }: {
  children: ReactNode; eyebrow: string; title: string; description?: string; sourceLabel?: string;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
}) {
  useAppearance();
  return <ScreenFrame sourceLabel={sourceLabel}>
    <ScrollView ref={scrollRef} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader eyebrow={eyebrow} title={title} description={description} />
      {children}
      <ScreenFootnote />
    </ScrollView>
  </ScreenFrame>;
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  useAppearance();
  return <View style={[s.card, style]}>{children}</View>;
}

export function Tag({ text, background = colors.soft, color = colors.ink }: {
  text: string; background?: string; color?: string;
}) {
  useAppearance();
  return <View style={[s.tag, { backgroundColor: background }]}>
    <Text style={[s.tagText, { color }]}>{text}</Text>
  </View>;
}

export function Button({ label, onPress, variant = 'primary', tone = 'brand', expanded, danger = false, disabled = false, hint }: {
  label: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'tertiary'; danger?: boolean; disabled?: boolean; hint?: string;
  tone?: 'brand' | 'utility'; expanded?: boolean;
}) {
  useAppearance();
  const [focused, setFocused] = useState(false);
  const foreground = danger ? colors.error : tone === 'utility' ? colors.utility : colors.brand;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
    accessibilityState={{ disabled, ...(expanded === undefined ? {} : { expanded }) }} aria-expanded={expanded}
    disabled={disabled} onPress={onPress} hitSlop={4}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [
      s.button,
      variant === 'secondary' && s.secondary,
      variant === 'tertiary' && s.tertiary,
      tone === 'utility' && variant !== 'primary' && {
        borderColor: colors.utility,
        backgroundColor: expanded ? colors.utilitySoft : 'transparent',
      },
      danger && variant === 'primary' && { backgroundColor: colors.error },
      danger && variant === 'secondary' && { borderColor: colors.error },
      focused && [s.buttonFocus, { outlineColor: foreground }],
      { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
    ]}>
    <Text style={[s.buttonText, variant !== 'primary' && { color: foreground }]}>{label}</Text>
  </Pressable>;
}

export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  useAppearance();
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} aria-expanded={open}
      onPress={() => setOpen(value => !value)} style={[s.button, s.tertiary]}>
      <Text style={[s.buttonText, { color: colors.brand }]}>{open ? '− ' : '+ '}{title}</Text>
    </Pressable>
    {open ? children : null}
  </View>;
}

export function StepHeading({ children }: { children: string }) {
  useAppearance();
  const ref = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    if (Platform.OS === 'web') {
      (ref.current as unknown as { focus?: () => void })?.focus?.();
    } else {
      const node = findNodeHandle(ref.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }
    announceImportant(children);
  }, [children]);
  return <Text ref={ref} accessibilityRole="header" {...(Platform.OS === 'web' ? { tabIndex: -1 } : {})}
    style={s.sectionTitle}>{children}</Text>;
}

type Box = { x: number; y: number; width: number; height: number };

export function Segmented<T extends string | number>({ value, options, onChange, label, disabled = false }: {
  value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label?: string; disabled?: boolean;
}) {
  useAppearance();
  // El recuadro de la opción elegida se desliza hasta la nueva opción en lugar de saltar.
  const reducedMotion = useReducedMotion();
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const pos = useRef(new Animated.ValueXY()).current;
  const size = useRef(new Animated.ValueXY()).current;
  const placed = useRef(false);
  const target = boxes[String(value)];
  useEffect(() => {
    if (!target) return;
    const to = { pos: { x: target.x, y: target.y }, size: { x: target.width, y: target.height } };
    if (!placed.current || reducedMotion) {
      // Primera vez (o movimiento reducido): se coloca sin animación.
      pos.setValue(to.pos); size.setValue(to.size); placed.current = true;
      return;
    }
    const config = { duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false };
    const slide = Animated.parallel([
      Animated.timing(pos, { ...config, toValue: to.pos }),
      Animated.timing(size, { ...config, toValue: to.size }),
    ]);
    slide.start();
    return () => slide.stop();
  }, [target?.x, target?.y, target?.width, target?.height, reducedMotion]); // eslint-disable-line react-hooks/exhaustive-deps

  return <View style={s.segmented} accessibilityRole="radiogroup" accessibilityLabel={label}>
    {target ? <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no"
      style={[s.segmentIndicator, { left: pos.x, top: pos.y, width: size.x, height: size.y }]} /> : null}
    {options.map(option => {
      const checked = value === option.value;
      const key = String(option.value);
      return <Pressable key={key}
        onLayout={event => {
          const { x, y, width, height } = event.nativeEvent.layout;
          setBoxes(current => {
            const old = current[key];
            return old && old.x === x && old.y === y && old.width === width && old.height === height
              ? current : { ...current, [key]: { x, y, width, height } };
          });
        }}
        accessibilityRole="radio"
        accessibilityLabel={option.label}
        accessibilityState={{ checked, disabled }} disabled={disabled}
        {...(Platform.OS === 'web' ? {
          tabIndex: checked ? 0 : -1,
          'aria-checked': checked,
          onKeyDown: (nativeEvent: Parameters<NonNullable<ComponentProps<typeof Pressable>['onKeyDown']>>[0]) => {
            // This branch is web-only; RN's declared native event differs from the DOM event.
            const event = nativeEvent as unknown as KeyboardEvent<HTMLElement>;
            if (disabled) return;
            if (event.key === ' ' || event.key === 'Enter') {
              event.preventDefault(); onChange(option.value);
            } else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) {
              event.preventDefault();
              const index = options.findIndex(item => item.value === option.value);
              const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1;
              const next = (index + direction + options.length) % options.length;
              onChange(options[next].value);
              event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
            }
          },
        } : {})}
        hitSlop={2}
        onPress={() => onChange(option.value)}
        style={({ pressed }) => [s.segment, checked && !target && s.segmentActive, pressed && !checked && { opacity: 0.8 }]}>
        <Text style={[s.segmentText, checked && s.segmentTextActive]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

export function SwitchRow({ label, hint, value, onValueChange }: {
  label: string; hint?: string; value: boolean; onValueChange: (next: boolean) => void;
}) {
  useAppearance();
  return <View style={[s.between, { minHeight: 48, paddingVertical: 4 }]}>
    <Text accessible={false} importantForAccessibility="no" accessibilityElementsHidden
      style={[s.body, { color: colors.muted, flexShrink: 1 }]}>{label}</Text>
    <Switch
      {...(Platform.OS === 'web' ? {} : { accessibilityRole: 'switch' as const, accessibilityState: { checked: value } })}
      accessibilityLabel={label}
      accessibilityHint={hint}
      value={value}
      onValueChange={onValueChange}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      trackColor={{ false: colors.line, true: colors.brand }}
      thumbColor={colors.paper}
    />
  </View>;
}

export function FieldError({ message }: { message: string | null | undefined }) {
  useAppearance();
  if (!message) return null;
  return <View accessibilityLiveRegion="polite" style={s.errorBox}>
    <Text style={s.errorText}>Error: {message}</Text>
  </View>;
}

export function Label({ children }: { children: ReactNode }) { useAppearance(); return <Text style={s.label}>{children}</Text>; }
export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  useAppearance();
  return <Text style={[s.body, muted && { color: colors.muted }]}>{children}</Text>;
}
export function SectionTitle({ children }: { children: ReactNode }) {
  useAppearance();
  return <Text accessibilityRole="header" style={s.sectionTitle}>{children}</Text>;
}
export function Loading({ label = 'Cargando la combinación seleccionada…' }: { label?: string }) {
  useAppearance();
  return <Card><View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
    <ActivityIndicator color={colors.brand} accessibilityLabel={label} />
    <Body muted>{label}</Body>
  </View></Card>;
}
export function Divider({ label }: { label?: string }) {
  useAppearance();
  if (!label) return <View style={s.divider} />;
  return <View style={[s.row, { flexWrap: 'nowrap', gap: 10 }]}>
    <View style={[s.divider, { flex: 1 }]} />
    <Text style={s.label}>{label}</Text>
    <View style={[s.divider, { flex: 1 }]} />
  </View>;
}
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  useAppearance();
  return <Card style={{ paddingVertical: 24 }}><Tag text="EN PREPARACIÓN" /><SectionTitle>{title}</SectionTitle>
    <Body muted>{children}</Body></Card>;
}

/** Estilos compartidos. Se recalculan cuando cambia el tema o el tamaño de letra. */
export const s = themed(() => StyleSheet.create({
  // El fondo verde cubre también la zona de la barra de estado, sobre el encabezado.
  screen: { flex: 1, backgroundColor: colors.header },
  body0: { flex: 1, backgroundColor: colors.background },
  brandBar: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, backgroundColor: colors.header, gap: 10 },
  brandTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  themeToggle: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
  },
  themeToggleIcon: { color: colors.onHeader, fontSize: 22, lineHeight: 26 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  brandLogo: { width: 34, height: 34 },
  brandLogoLayer: { position: 'absolute', top: 0, left: 0, width: 34, height: 34 },
  brand: { fontSize: fs(20), fontWeight: '900', letterSpacing: 3, color: colors.onHeader },
  brandDot: { color: colors.accent },
  region: { color: colors.brandSoft, fontSize: fs(12), marginTop: 1 },
  content: { padding: 20, paddingBottom: 96, gap: 16, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  eyebrow: { fontSize: fs(11), fontWeight: '800', letterSpacing: 1.6, color: colors.brand, textTransform: 'uppercase' },
  title: { fontSize: fs(30), lineHeight: fs(36), fontWeight: '800', color: colors.ink, letterSpacing: -0.6 },
  description: { color: colors.muted, fontSize: fs(14), lineHeight: fs(21), maxWidth: 640 },
  card: {
    backgroundColor: colors.paper, padding: 18, gap: 12, borderRadius: 20,
    borderColor: colors.line, borderWidth: 1, alignItems: 'stretch',
    // Sombra suave con tinte de marca: da profundidad sin endurecer el contraste.
    shadowColor: colors.brand, shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  tag: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7, alignSelf: 'flex-start', maxWidth: '100%' },
  tagText: { fontSize: fs(11), lineHeight: fs(15), letterSpacing: 0.4, fontWeight: '800', flexShrink: 1 },
  button: {
    backgroundColor: colors.brand, borderRadius: 12, minHeight: 48,
    paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center', justifyContent: 'center',
  },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.brand },
  tertiary: { backgroundColor: 'transparent' },
  buttonFocus: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.brand, outlineOffset: 3 },
  buttonText: { fontWeight: '700', color: colors.onBrand, fontSize: fs(14), textAlign: 'center', flexShrink: 1 },
  segmented: {
    flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.soft,
    borderRadius: 12, padding: 4, gap: 4,
  },
  segment: {
    flexGrow: 1, minWidth: 96, minHeight: 48, paddingVertical: 10, paddingHorizontal: 10,
    borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent',
  },
  segmentActive: { backgroundColor: colors.paper, borderColor: colors.brand },
  segmentIndicator: {
    position: 'absolute', borderRadius: 9, borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.paper,
    shadowColor: colors.brand, shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  segmentText: { color: colors.muted, fontSize: fs(13), fontWeight: '700', textAlign: 'center' },
  segmentTextActive: { color: colors.brand },
  label: { color: colors.muted, fontSize: fs(11), fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  body: { color: colors.ink, fontSize: fs(14), lineHeight: fs(20) },
  sectionTitle: { color: colors.ink, fontSize: fs(18), fontWeight: '700' },
  input: {
    backgroundColor: colors.input, borderWidth: 1, borderColor: colors.line, borderRadius: 12,
    minHeight: 48, paddingHorizontal: 14, paddingVertical: 12, color: colors.ink, fontSize: fs(15),
  },
  errorBox: {
    backgroundColor: colors.errorBg, borderWidth: 1, borderColor: colors.error,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
  },
  errorText: { color: colors.error, fontSize: fs(13), lineHeight: fs(19), fontWeight: '700' },
  divider: { height: 1, backgroundColor: colors.line },
  footnote: { color: colors.muted, fontSize: fs(11), lineHeight: fs(17), textAlign: 'center', paddingTop: 8 },
}));
