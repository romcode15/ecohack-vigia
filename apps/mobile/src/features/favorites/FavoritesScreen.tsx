import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, Divider, Empty, Label, Screen, Segmented, Tag, s } from '../../components/ui';
import { MAX_FAVORITES } from '../../domain/favorites.ts';
import type { Favorite } from '../../domain/favorites.ts';
import { levelColors, levelLabels, viewLevel } from '../../domain/risk.ts';
import type { ClockMode, DataMode, Level } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { colors } from '../../theme';
import { demoServerUrl } from '../../services/risk-repository';

function demoServerUrlSafe(apiUrl: string): string {
  try { return demoServerUrl(apiUrl); } catch { return 'el puerto 8001'; }
}

function FavoriteCard({ favorite }: { favorite: Favorite }) {
  const app = useVigia();
  const [label, setLabel] = useState(favorite.label);
  const [notice, setNotice] = useState('');
  const cells = app.load.data?.features.filter(cell => cell.properties.subscription_cell === favorite.id) || [];
  const levels = cells.map(cell => viewLevel(cell, app.asOf));
  const known = levels.filter(level => level !== 'unknown');
  const highest = (['high', 'moderate', 'low'] as const).find(level => known.includes(level));
  return <Card>
    <Label>Nombre privado · solo en este dispositivo</Label>
    <TextInput style={s.input} accessibilityLabel={'Nombre de ' + favorite.label} maxLength={40} value={label} onChangeText={setLabel} />
    <Tag text="MUESTRA PARCIAL DE LA ZONA" />
    {cells.length ? <View style={[s.row, { gap: 8 }]}>
      <Tag text={highest ? levelLabels[highest].toUpperCase() : 'SIN ESTIMACIÓN'}
        background={highest ? levelColors[highest] + '20' : colors.soft}
        color={highest ? levelColors[highest] : colors.muted} />
      <Body muted>{known.length} de {cells.length} celdas con estimación.</Body>
    </View> : <Tag text="SIN DATOS EN ESTA CARGA" />}
    <Body muted>Este resumen corresponde solo a la amenaza y al horizonte elegidos en Mapa. No representa todas las celdas de la favorita.</Body>
    <Button label="Ver una celda en el mapa" onPress={() => {
      if (app.focusFavorite(favorite.id)) router.navigate('/');
      else setNotice('La zona no está incluida en los datos cargados.');
    }} />
    <View style={s.row}><Button label="Guardar nombre"
        disabled={!label.trim() || label.trim() === favorite.label} onPress={() => app.saveFavorite(favorite.id, label)} />
      <Pressable accessibilityRole="button" accessibilityLabel="Eliminar zona"
        accessibilityHint={'Quita ' + favorite.label + ' de tus favoritas en este dispositivo'}
        onPress={() => app.removeFavorite(favorite.id)}
        style={({ pressed }) => [s.button, s.secondary, { opacity: pressed ? 0.75 : 1 }]}>
        <Text style={[s.buttonText, { color: colors.error }]}>Eliminar zona</Text>
      </Pressable></View>
    {notice ? <Body>{notice}</Body> : null}
  </Card>;
}
export default function FavoritesScreen() {
  const app = useVigia();
  const [url, setUrl] = useState(app.apiUrl);
  return <Screen eyebrow="TUS ZONAS · CONFIGURACIÓN" title="Lugares que te importan."
    description={'Guarda hasta ' + MAX_FAVORITES + ' zonas desde el mapa. Los nombres personales no se envían al servidor.'}>
    {!app.favorites.length ? <Empty title="Aún no hay favoritas.">Elige una celda en Mapa y pulsa Guardar zona. Se conservará su celda territorial más amplia, sin coordenadas exactas.</Empty> : null}
    {app.favorites.map(favorite => <FavoriteCard key={favorite.id} favorite={favorite} />)}
    {app.favoriteError ? <Body>{app.favoriteError}</Body> : null}
    <Body muted>Guardar favoritas aún no crea suscripciones a avisos. No se solicita ubicación ni seguimiento en segundo plano.</Body>
    <Divider label="Configuración de conexión" />
    <Card><Label>Origen de los datos</Label>
      <Segmented<DataMode> label="Origen de los datos" value={app.dataMode} onChange={app.setDataMode} options={[
        { value: 'api', label: 'Servidor Vigía' }, { value: 'bundled', label: 'Ejemplos incluidos' },
      ]} />
      {app.dataMode === 'api' ? <>
        <Label>Servidor principal (motor del Damas)</Label>
        <TextInput style={s.input} accessibilityLabel="Dirección del servidor Vigía" autoCapitalize="none" autoCorrect={false} value={url} onChangeText={setUrl}
          keyboardType="url" returnKeyType="done" onSubmitEditing={() => app.setApiUrl(url)} />
        <Button label="Aplicar dirección" secondary onPress={() => app.setApiUrl(url)} />
        <Body muted>{'Primero se consulta la última reconstrucción del motor en ' + app.apiUrl
          + '. Si no hay una vigente, se usa la demostración de FastAPI en ' + demoServerUrlSafe(app.apiUrl)
          + ' y el mapa lo indica. Si ninguno responde, se muestra el error.'}</Body>
      </> : null}
      <Label>Reloj de los ejemplos sintéticos</Label>
      <Segmented<ClockMode> value={app.clockMode} onChange={app.setClockMode} options={[
        { value: 'reference', label: 'Hora del ejemplo' }, { value: 'current', label: 'Hora actual' },
      ]} />
      <Body muted>La hora del ejemplo conserva su instantánea para explorar colores. La hora actual permite comprobar el vencimiento. Los datos operativos nunca usan el reloj fijo.</Body>
    </Card>
  </Screen>;
}
