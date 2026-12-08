import { useState } from 'react';
import { router } from 'expo-router';
import { TextInput, View } from 'react-native';
import { Body, Button, Card, Empty, Label, Screen, Segmented, Tag, s } from '../../components/ui';
import { MAX_FAVORITES } from '../../domain/favorites.ts';
import type { Favorite } from '../../domain/favorites.ts';
import { levelLabels, viewLevel } from '../../domain/risk.ts';
import type { ClockMode, DataMode, Level } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';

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
    <Body muted>{cells.length ? cells.length + ' celdas cargadas: ' + known.length + ' con estimación y '
      + (cells.length - known.length) + ' sin estimación. Nivel más alto en esta muestra: ' + (highest ? levelLabels[highest] : 'sin estimación') + '.'
      : 'Esta zona no tiene celdas en la respuesta cargada.'}</Body>
    <Body muted>Este resumen corresponde solo a la amenaza y al horizonte elegidos en Mapa. No representa todas las celdas de la favorita.</Body>
    <Button label="Ver una celda en el mapa" onPress={() => {
      if (app.focusFavorite(favorite.id)) router.navigate('/');
      else setNotice('La zona no está incluida en los datos cargados.');
    }} />
    <View style={s.row}><Button label="Guardar nombre" secondary disabled={!label.trim()} onPress={() => app.saveFavorite(favorite.id, label)} />
      <Button label="Eliminar" secondary onPress={() => app.removeFavorite(favorite.id)} /></View>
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
    <Card><Label>Herramientas de demostración</Label>
      <Segmented<DataMode> value={app.dataMode} onChange={app.setDataMode} options={[
        { value: 'bundled', label: 'Ejemplos incluidos' }, { value: 'api', label: 'API de desarrollo' },
      ]} />
      {app.dataMode === 'api' ? <>
        <TextInput style={s.input} accessibilityLabel="Dirección de la API de desarrollo" autoCapitalize="none" autoCorrect={false} value={url} onChangeText={setUrl} />
        <Button label="Aplicar dirección" secondary onPress={() => app.setApiUrl(url)} />
        <Body muted>Una conexión fallida se muestra como error; no se reemplaza silenciosamente por ejemplos.</Body>
      </> : null}
      <Label>Reloj de los ejemplos sintéticos</Label>
      <Segmented<ClockMode> value={app.clockMode} onChange={app.setClockMode} options={[
        { value: 'reference', label: 'Hora del ejemplo' }, { value: 'current', label: 'Hora actual' },
      ]} />
      <Body muted>La hora del ejemplo conserva su instantánea para explorar colores. La hora actual permite comprobar el vencimiento. Los datos operativos nunca usan el reloj fijo.</Body>
    </Card>
  </Screen>;
}
