import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';
import { colors } from '../theme';
import { useOptionalVigia } from '../state/AppProvider';

/** Header badge: says whether the screen shows synthetic examples or the Damas engine. */
function SourceBadge() {
  const app = useOptionalVigia();
  if (!app || app.dataMode === 'bundled') return <Tag text="DEMOSTRACIÓN" color={colors.ink} background={colors.accent} />;
  if (app.riskSource === 'replay') return <Tag text="DATOS REALES · PILOTO DAMAS" color={colors.paper} background={colors.ink} />;
  if (app.riskSource === 'demo-server') return <Tag text="DEMOSTRACIÓN · SERVIDOR" color={colors.ink} background={colors.accent} />;
  return null;
}

export function Screen({ children, eyebrow, title, description, sourceLabel }: {
  children: ReactNode; eyebrow: string; title: string; description?: string; sourceLabel?: string;
}) {
  return <SafeAreaView style={s.screen} edges={['top']}>
    <View style={s.brandBar}>
      <View><Text style={s.brand}>VIGÍA<Text style={s.brandDot}> ·</Text></Text>
        <Text style={s.region}>Santo Domingo de los Tsáchilas</Text></View>
      {sourceLabel ? <Tag text={sourceLabel} /> : <SourceBadge />}
    </View>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={{ gap: 7 }}>
        <Text style={s.eyebrow}>{eyebrow}</Text>
        <Text style={s.title}>{title}</Text>
        {description ? <Text style={s.description}>{description}</Text> : null}
      </View>
      {children}
      <Text style={s.footnote}>Prototipo experimental · Las estimaciones no garantizan seguridad.</Text>
    </ScrollView>
  </SafeAreaView>;
}
export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Tag({ text, background = colors.soft, color = colors.ink }: {
  text: string; background?: string; color?: string;
}) {
  return <View style={[s.tag, { backgroundColor: background }]}>
    <Text style={[s.tagText, { color }]}>{text}</Text>
  </View>;
}
export function Button({ label, onPress, secondary = false, disabled = false, hint }: {
  label: string; onPress?: () => void; secondary?: boolean; disabled?: boolean; hint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}>
    <Text style={[s.buttonText, secondary && { color: colors.ink }]}>{label}</Text>
  </Pressable>;
}
export function Segmented<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label?: string;
}) {
  return <View style={s.segmented} accessibilityRole="radiogroup" accessibilityLabel={label}>{options.map(option => <Pressable key={option.value}
    accessibilityRole="radio" accessibilityState={{ checked: value === option.value }}
    onPress={() => onChange(option.value)}
    style={[s.segment, value === option.value && s.segmentActive]}>
    <Text style={[s.segmentText, value === option.value && s.segmentTextActive]}>{option.label}</Text>
  </Pressable>)}</View>;
}
export function Label({ children }: { children: ReactNode }) { return <Text style={s.label}>{children}</Text>; }
export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[s.body, muted && { color: colors.muted }]}>{children}</Text>;
}
export function SectionTitle({ children }: { children: ReactNode }) { return <Text style={s.sectionTitle}>{children}</Text>; }
export function Loading() {
  return <Card><ActivityIndicator color={colors.ink} /><Body muted>Cargando la combinación seleccionada…</Body></Card>;
}
export function Divider({ label }: { label?: string }) {
  if (!label) return <View style={s.divider} />;
  return <View style={[s.row, { flexWrap: 'nowrap', gap: 10 }]}>
    <View style={[s.divider, { flex: 1 }]} />
    <Text style={s.label}>{label}</Text>
    <View style={[s.divider, { flex: 1 }]} />
  </View>;
}
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return <Card style={{ paddingVertical: 30 }}><Tag text="EN PREPARACIÓN" /><SectionTitle>{title}</SectionTitle>
    <Body muted>{children}</Body></Card>;
}
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  brandBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line,
    backgroundColor: colors.paper, gap: 8 },
  brand: { fontSize: 23, fontWeight: '900', letterSpacing: 3, color: colors.ink },
  brandDot: { color: '#78993B' },
  region: { color: colors.muted, fontSize: 10, marginTop: 3 },
  content: { padding: 20, paddingBottom: 28, gap: 16, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 2, color: colors.muted, textTransform: 'uppercase' },
  title: { fontSize: 32, lineHeight: 37, fontWeight: '800', color: colors.ink, letterSpacing: -0.8 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 21, maxWidth: 640 },
  card: { backgroundColor: colors.paper, padding: 18, gap: 12, borderRadius: 20,
    borderColor: colors.line, borderWidth: 1, alignItems: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  tag: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7, alignSelf: 'flex-start' },
  tagText: { fontSize: 9, lineHeight: 13, letterSpacing: 0.5, fontWeight: '800' },
  button: { backgroundColor: colors.ink, borderRadius: 12, minHeight: 46,
    paddingHorizontal: 16, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: colors.soft },
  buttonText: { fontWeight: '700', color: colors.paper, fontSize: 13 },
  segmented: { flexDirection: 'row', backgroundColor: colors.soft, borderRadius: 12, padding: 4, gap: 4 },
  segment: { flex: 1, paddingVertical: 11, paddingHorizontal: 8, borderRadius: 9, alignItems: 'center' },
  segmentActive: { backgroundColor: colors.ink },
  segmentText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  segmentTextActive: { color: colors.paper },
  label: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  body: { color: colors.ink, fontSize: 13, lineHeight: 20 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  input: { backgroundColor: '#F7F9F5', borderWidth: 1, borderColor: colors.line, borderRadius: 12,
    minHeight: 46, paddingHorizontal: 14, paddingVertical: 12, color: colors.ink, fontSize: 14 },
  divider: { height: 1, backgroundColor: colors.line },
  footnote: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: 'center', paddingTop: 8 },
});
