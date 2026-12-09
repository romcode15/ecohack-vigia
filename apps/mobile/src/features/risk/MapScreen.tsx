import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Body, Button, Card, Label, Loading, Screen, Segmented, Tag, s } from '../../components/ui';
import { formatTime, levelColors, levelLabels } from '../../domain/risk.ts';
import type { Hazard, Horizon, Level } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { colors } from '../../theme';
import RiskMap from './RiskMap';
import { CellCard } from './CellCard';

export default function MapScreen() {
  const app = useVigia();
  const [showTiles, setShowTiles] = useState(true);
  const data = app.load.data;
  const saved = app.favorites.some(item => item.id === app.selected?.properties.subscription_cell);
  return <Screen eyebrow="PREVENCIÓN · TERRITORIO" title="Tu zona, con contexto."
    description={app.dataMode === 'bundled' ? 'Explora las condiciones con ejemplos incluidos.'
      : app.riskSource === 'demo-server' ? 'Sin reconstrucción vigente del motor: se muestran los ejemplos sintéticos del servidor.'
        : 'Datos calculados por el motor preventivo del Damas.'}>
    <Card>
      <Segmented<Hazard> value={app.hazard} onChange={app.setHazard}
        options={[{ value: 'flood', label: 'Inundación' }, { value: 'landslide', label: 'Deslizamiento' }]} />
      <Segmented<Horizon> value={app.horizon} onChange={app.setHorizon}
        options={[{ value: 24, label: 'Próximas 24 h' }, { value: 6, label: 'Próximas 6 h' }]} />
      {data ? <View style={s.row}>
        <Tag text={app.riskSource === 'replay' ? 'RECONSTRUCCIÓN DEL MOTOR'
          : app.riskSource === 'demo-server' ? 'RESPALDO · DEMO DEL SERVIDOR' : 'EJEMPLOS INCLUIDOS'} />
        <Body muted>{app.asOf === data.metadata.reference_time ? 'Reloj del ejemplo: ' : 'Hora de consulta: '}{formatTime(app.asOf)}</Body>
      </View> : null}
    </Card>
    {app.dataMode === 'api' ? <Card>
      <Body muted>{app.load.refreshing ? 'Buscando una actualización…' : 'Consulta automática cada minuto mientras la app está activa.'}
        {app.load.updatedAt ? '\nÚltima consulta completada: ' + formatTime(app.load.updatedAt) : ''}</Body>
      <Button label="Actualizar ahora" secondary disabled={app.load.refreshing || app.load.status === 'loading'} onPress={app.reload} />
      {data && app.load.error ? <Body>No se pudo actualizar: {app.load.error} Se conserva la captura anterior con su vigencia original.</Body> : null}
    </Card> : null}
    {app.riskSource === 'demo-server' && app.load.fallbackReason ? <Body muted>
      Motivo del respaldo: {app.load.fallbackReason}. Para datos reales, deja corriendo api:serve y api:refresh -- --watch.
    </Body> : null}
    {app.load.status === 'loading' ? <Loading /> : null}
    {app.load.status === 'error' ? <Card><Label>No hay información disponible</Label>
      <Body>{app.load.error}</Body><Button label="Volver a intentar" onPress={app.reload} /></Card> : null}
    {data ? <>
      <Card style={{ padding: 8 }}>
        <RiskMap data={data} asOf={app.asOf} selectedId={app.selected?.id || null} onSelect={app.selectCell} showTiles={showTiles} />
        <View style={[s.between, { paddingHorizontal: 10 }]}>
          <Body muted>Mapa base en línea</Body><Switch
            accessibilityLabel={`Mapa base en línea: ${showTiles ? 'activado' : 'desactivado'}`}
            value={showTiles}
            onValueChange={setShowTiles} trackColor={{ true: colors.ink }} />
        </View>
        <View style={[s.row, { padding: 10 }]}>{(['low', 'moderate', 'high', 'unknown'] as Level[]).map(level =>
          <View key={level} style={s.row}
            accessible
            accessibilityLabel={`Color ${level === 'low' ? 'verde' : level === 'moderate' ? 'amarillo' : level === 'high' ? 'rojo' : 'gris'}: nivel ${levelLabels[level].toLowerCase()}`}>
            <View style={{ height: 8, width: 8, borderRadius: 4, backgroundColor: levelColors[level] }} />
            <Text style={{ fontSize: 11, color: colors.muted }}>{levelLabels[level]}</Text>
          </View>)}</View>
        <Body muted>Contorno discontinuo: cobertura parcial. Toca una celda para ver sus datos.</Body>
      </Card>
      <Body muted>{data.metadata.notice}</Body>
      {app.selected ? <>
        <CellCard data={data} cell={app.selected} asOf={app.asOf} />
        {app.selected.properties.subscription_cell ? (
          saved
            ? <Button label="Zona guardada en Favoritas" secondary disabled />
            : <Button label="Guardar zona en Favoritas"
                onPress={() => {
                  const id = app.selected?.properties.subscription_cell;
                  if (id) app.saveFavorite(id, 'Zona ' + (app.favorites.length + 1));
                }} />
        ) : <Body muted>Esta celda no admite guardar como zona de seguimiento.</Body>}
        <Body muted>Se guarda una zona más amplia en este dispositivo. Los avisos aún no están habilitados.</Body>
      </> : null}
    </> : null}
    {app.favoriteError ? <Body>{app.favoriteError}</Body> : null}
  </Screen>;
}
