import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { announceImportant, Body, Button, Label, Segmented } from '../../components/ui';
import { levelColors, levelLabels, levelTagBackgrounds, levelTextColors } from '../../domain/risk.ts';
import type { ColorMode, TextSize, ThemeMode } from '../../theme';
import { colors, fs } from '../../theme';
import { useAppearance } from '../../state/AppearanceProvider';

const preview = ['low', 'moderate', 'high'] as const;
const themeNames: Record<ThemeMode, string> = { system: 'automático', light: 'claro', dark: 'oscuro' };
const sizeNames: Record<TextSize, string> = { normal: 'normal', large: 'grande', xlarge: 'muy grande' };

/** Opciones de accesibilidad: colores para daltonismo, tamaño de letra y tema. Se guardan en el teléfono. */
export function AppearanceOptions() {
  const { appearance, setAppearance } = useAppearance();
  return <View style={{ gap: 12 }}>
    <Label>Colores de los niveles</Label>
    <Segmented<ColorMode> label="Colores de los niveles" value={appearance.color}
      onChange={color => {
        setAppearance({ color });
        announceImportant(color === 'cvd' ? 'Colores para daltonismo activados.' : 'Colores estándar.');
      }}
      options={[{ value: 'standard', label: 'Estándar' }, { value: 'cvd', label: 'Para daltonismo' }]} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessible
      accessibilityLabel={'Vista previa de colores: ' + preview.map(level => levelLabels[level]).join(', ')}>
      {preview.map(level => <View key={level} style={{
        flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10,
        borderRadius: 8, backgroundColor: levelTagBackgrounds[level],
      }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: levelColors[level] }} />
        <Text style={{ color: levelTextColors[level], fontSize: fs(13), fontWeight: '800' }}>{levelLabels[level]}</Text>
      </View>)}
    </View>
    <Body muted>"Para daltonismo" usa azul, amarillo y rojo oscuro, que se distinguen aunque no veas bien el verde o el rojo. El nivel siempre aparece también escrito.</Body>

    <Label>Tamaño de letra</Label>
    <Segmented<TextSize> label="Tamaño de letra" value={appearance.text}
      onChange={text => { setAppearance({ text }); announceImportant('Letra ' + sizeNames[text] + '.'); }}
      options={[{ value: 'normal', label: 'Normal' }, { value: 'large', label: 'Grande' }, { value: 'xlarge', label: 'Muy grande' }]} />
    <Text style={{ color: colors.ink, fontSize: fs(15), lineHeight: fs(22) }}>Así se verá el texto de la app.</Text>
    <Body muted>Se suma al tamaño de letra que tengas en los ajustes del teléfono.</Body>

    <Label>Tema</Label>
    <Segmented<ThemeMode> label="Tema" value={appearance.theme}
      onChange={theme => { setAppearance({ theme }); announceImportant('Tema ' + themeNames[theme] + '.'); }}
      options={[{ value: 'system', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]} />
    <Body muted>Automático usa el mismo modo que tu teléfono. También puedes cambiarlo con la luna o el sol de arriba.</Body>
  </View>;
}

/** Símbolo universal de accesibilidad (figura con brazos abiertos dentro de un círculo), dibujado con formas. */
function AccessibilityIcon({ color }: { color: string }) {
  const bar = { position: 'absolute' as const, backgroundColor: color, borderRadius: 2 };
  return <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2.5, borderColor: color }}>
    <View style={[bar, { width: 6, height: 6, borderRadius: 3, top: 3.5, left: 10.5 }]} />
    <View style={[bar, { width: 19, height: 2.5, top: 10.5, left: 4 }]} />
    <View style={[bar, { width: 3, height: 8, top: 11, left: 12 }]} />
    <View style={[bar, { width: 2.5, height: 9, top: 17.5, left: 9.5, transform: [{ rotate: '20deg' }] }]} />
    <View style={[bar, { width: 2.5, height: 9, top: 17.5, left: 15, transform: [{ rotate: '-20deg' }] }]} />
  </View>;
}

/**
 * Bolita flotante de accesibilidad, visible en todas las pestañas. Abre un panel con las opciones.
 * `bottom` es la distancia al borde inferior, para quedar por encima de la barra de pestañas.
 */
export function AccessibilityFab({ bottom }: { bottom: number }) {
  useAppearance();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir opciones de accesibilidad"
      accessibilityHint="Colores para daltonismo, tamaño de letra y tema claro u oscuro"
      onPress={() => setOpen(true)} hitSlop={6}
      style={({ pressed }) => [{
        position: 'absolute', right: 18, bottom, width: 58, height: 58, borderRadius: 29,
        alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand,
        borderWidth: 2, borderColor: colors.paper,
        shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6,
      }, pressed && { transform: [{ scale: 0.94 }] }]}>
      <AccessibilityIcon color={colors.onBrand} />
    </Pressable>

    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar opciones de accesibilidad"
          onPress={() => setOpen(false)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
        <View accessibilityViewIsModal style={{
          backgroundColor: colors.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22,
          maxHeight: '85%', paddingBottom: insets.bottom + 12,
        }}>
          <View style={{ alignItems: 'center', paddingTop: 10 }}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}>
              <AccessibilityIcon color={colors.onBrand} />
            </View>
            <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: fs(20), fontWeight: '800', flexShrink: 1 }}>Accesibilidad</Text>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
            <AppearanceOptions />
            <Button label="Listo" onPress={() => setOpen(false)} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
