import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Linking, TextInput, View } from 'react-native';
import {
  announceImportant, Body, Button, Card, Empty, FieldError, Label, Screen, Segmented, Tag, s,
} from '../../components/ui';
import { MAX_FAVORITES } from '../../domain/favorites.ts';
import type { Favorite } from '../../domain/favorites.ts';
import { hazardLabels, levelLabels, levelTagBackgrounds, levelTextColors, viewLevel } from '../../domain/risk.ts';
import type { ClockMode, DataMode } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { colors } from '../../theme';
import { demoServerUrl, normalizeApiUrl } from '../../services/risk-repository';
import { InstallationSyncCard } from './InstallationSyncCard';
import { geographicReference } from '../../domain/zone-reference.ts';
import { horizonText } from '../../domain/presentation.ts';
import { useAppearance } from '../../state/AppearanceProvider';

function demoServerUrlSafe(apiUrl: string): string {
  try { return demoServerUrl(apiUrl); } catch { return 'el puerto 8001'; }
}

function FavoriteCard({ favorite }: { favorite: Favorite }) {
  useAppearance();
  const app = useVigia();
  const [label, setLabel] = useState(favorite.label);
  const [notice, setNotice] = useState('');
  useEffect(() => { setLabel(favorite.label); }, [favorite.label]);
  const cells = app.load.data?.features.filter(cell => cell.properties.subscription_cell === favorite.id) || [];
  const levels = cells.map(cell => viewLevel(cell, app.asOf));
  const known = levels.filter(level => level !== 'unknown');
  const highest = (['high', 'moderate', 'low'] as const).find(level => known.includes(level));
  return <Card>
    <Label>Nombre privado · solo en este dispositivo</Label>
    <TextInput
      style={s.input}
      accessibilityLabel={'Nombre de ' + favorite.label}
      accessibilityHint="Hasta 40 caracteres, guardado solo en este dispositivo"
      placeholder="Nombre de la zona"
      placeholderTextColor={colors.muted}
      maxLength={40}
      value={label}
      onChangeText={value => { setLabel(value); setNotice(''); }}
    />
    <Tag text="MUESTRA PARCIAL DE LA ZONA" />
    {cells.length ? <View style={[s.row, { gap: 8 }]}>
      <Tag text={highest ? levelLabels[highest].toUpperCase() : 'SIN ESTIMACIÓN'}
        background={highest ? levelTagBackgrounds[highest] : colors.soft}
        color={highest ? levelTextColors[highest] : colors.muted} />
      <Body muted>{known.length} de {cells.length} celdas con estimación.</Body>
    </View> : <Tag text="SIN DATOS EN ESTA CARGA" />}
    <Body>{hazardLabels[app.hazard]} · {app.load.data ? horizonText(app.load.data) : `${app.horizon} horas`}</Body>
    {cells.length ? <Body muted>Referencia de una zona representada: {geographicReference(cells[0])}.</Body> : null}
    <Body muted>{levels.length - known.length} celdas sin estimación vigente. Este resumen solo representa la muestra cargada, no toda la favorita ni condiciones actuales si es una reconstrucción histórica.</Body>
    <Button label="Ver una celda en el mapa" variant="secondary"
      hint="Abre la pestaña Mapa y selecciona una celda dentro de esta zona"
      onPress={() => {
        if (app.focusFavorite(favorite.id)) {
          announceImportant('Mostrando zona favorita en el mapa.');
          router.navigate('/');
        } else {
          const msg = 'La zona no está incluida en los datos cargados.';
          setNotice(msg);
          announceImportant(msg);
        }
      }} />
    <View style={s.row}>
      <Button label="Guardar nombre"
        disabled={!label.trim() || label.trim() === favorite.label}
        onPress={() => {
          app.saveFavorite(favorite.id, label);
          const msg = 'Nombre actualizado a ' + label.trim() + '.';
          setNotice(msg);
          announceImportant(msg);
        }} />
      <Button label="Eliminar zona" variant="secondary" danger
        hint={'Quita ' + favorite.label + ' de tus favoritas en este dispositivo'}
        onPress={() => {
          app.removeFavorite(favorite.id);
          announceImportant('Zona ' + favorite.label + ' eliminada de favoritas.');
        }} />
    </View>
    {notice ? <View accessibilityLiveRegion="polite"><Body>{notice}</Body></View> : null}
  </Card>;
}

export function InternalSettings() {
  useAppearance();
  const app = useVigia();
  const [url, setUrl] = useState(app.apiUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  function applyUrl() {
    try {
      const normalized = normalizeApiUrl(url);
      setUrl(normalized);
      app.setApiUrl(normalized);
      setUrlError(null);
      const msg = 'Dirección del servidor aplicada: ' + normalized;
      setUrlNotice(msg);
      announceImportant(msg);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'La dirección no es válida.';
      setUrlError(msg);
      setUrlNotice(null);
      announceImportant('Error en dirección: ' + msg);
    }
  }

  return <Screen eyebrow="EQUIPO · CANAL INTERNO" title="Herramientas de desarrollo.">
    <Button label="Volver a Mis zonas" variant="tertiary" onPress={() => router.replace('/favorites')} />
    <Tag text="INTERNO · DEMOSTRACIONES IDENTIFICADAS" />
    {app.dataMode === 'api' ? <Button label="Abrir gestión de reportes" variant="tertiary"
      hint="Abre el panel privado en el navegador. Requiere una cuenta de Administrador o Moderador."
      onPress={() => { Linking.openURL(normalizeApiUrl(app.apiUrl) + '/admin').catch(() => {
        setUrlError('No se pudo abrir el panel. Revisa la conexión con el servidor.');
      }); }} /> : null}
    <Card>
      <Label>Origen de los datos</Label>
      <Segmented<DataMode> label="Origen de los datos" value={app.dataMode}
        onChange={value => {
          app.setDataMode(value);
          announceImportant(value === 'api' ? 'Modo Servidor Vigía activado.' : 'Modo Ejemplos incluidos activado.');
        }}
        options={[
          { value: 'api', label: 'Servidor Vigía' }, { value: 'bundled', label: 'Ejemplos incluidos' },
        ]} />
      {app.dataMode === 'api' ? <>
        <Label>Servidor principal (motor del Damas)</Label>
        <TextInput
          style={s.input}
          accessibilityLabel="Dirección del servidor Vigía"
          accessibilityHint="Escribe la dirección HTTP o HTTPS del servidor local, por ejemplo http://192.168.1.10:8000"
          placeholder="http://127.0.0.1:8000"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          value={url}
          onChangeText={value => { setUrl(value); setUrlError(null); setUrlNotice(null); }}
          keyboardType="url"
          returnKeyType="done"
          onSubmitEditing={applyUrl}
        />
        <FieldError message={urlError} />
        {urlNotice ? <View accessibilityLiveRegion="polite"><Body>{urlNotice}</Body></View> : null}
        <Button label="Aplicar dirección" onPress={applyUrl} />
        <Body muted>{'Primero se consulta la última reconstrucción del motor en ' + app.apiUrl
          + '. Si no hay una vigente, se usa la demostración de FastAPI en ' + demoServerUrlSafe(app.apiUrl)
          + ' y el mapa lo indica. Si ninguno responde, se muestra el error.'}</Body>
      </> : null}
      <Label>Reloj de los ejemplos sintéticos</Label>
      <Segmented<ClockMode> label="Reloj de los ejemplos sintéticos" value={app.clockMode}
        onChange={value => {
          app.setClockMode(value);
          announceImportant(value === 'reference' ? 'Reloj fijado a la hora del ejemplo.' : 'Reloj cambiado a la hora actual.');
        }}
        options={[
          { value: 'reference', label: 'Hora del ejemplo' }, { value: 'current', label: 'Hora actual' },
        ]} />
      <Body muted>La hora del ejemplo conserva su instantánea para explorar colores. La hora actual permite comprobar el vencimiento. Los datos operativos nunca usan el reloj fijo.</Body>
    </Card>
  </Screen>;
}

export default function FavoritesScreen() {
  useAppearance();
  const app = useVigia();
  return <Screen eyebrow="MIS ZONAS" title="Lugares que te importan."
    description={'Guarda hasta ' + MAX_FAVORITES + ' zonas desde Inicio. Los nombres personales solo quedan en este dispositivo.'}>
    {!app.favorites.length ? <Empty title="Aún no hay zonas guardadas.">Elige una zona en Inicio y pulsa Guardar zona.</Empty> : null}
    {app.favorites.map(favorite => <FavoriteCard key={favorite.id} favorite={favorite} />)}
    <FieldError message={app.favoriteError} />
    <InstallationSyncCard />
    <Button label="Ver mis avisos" variant="secondary" onPress={() => router.navigate('/alerts')} />
    <Button label="Mis reportes y resultados" variant="secondary" onPress={() => router.navigate('/my-reports')} />
    <Body muted>La bandeja necesita zonas vinculadas. Las notificaciones al teléfono aún no están habilitadas.</Body>
    <Button label="Acceso para personal de moderación" variant="tertiary" onPress={() => router.navigate('../management')} />
    {app.channel === 'interno' ? <Button label="Herramientas internas" variant="tertiary" onPress={() => router.navigate('../internal')} /> : null}
  </Screen>;
}
