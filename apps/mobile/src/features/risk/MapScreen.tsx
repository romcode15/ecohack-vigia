import { useCallback, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  announceImportant, Body, Button, Card, FieldError, Label, Loading,
  Screen, Segmented, Tag, s, useReducedMotion,
} from '../../components/ui';
import {
  levelColors, levelLabels, levelTagBackgrounds, levelTextColors, viewLevel,
} from '../../domain/risk.ts';
import type { Hazard, Horizon, Level } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { colors, fs } from '../../theme';
import { useAppearance } from '../../state/AppearanceProvider';
import { geographicReference, zoneLabel } from '../../domain/zone-reference.ts';
import RiskMap from './RiskMap';
import { CellCard } from './CellCard';
import { ExplanationPanel } from '../assistant/AssistantScreen';
import { router } from 'expo-router';

const LEVEL_ORDER: Record<Level, number> = { high: 0, moderate: 1, low: 2, unknown: 3 };

export default function MapScreen() {
  const { version: paletteVersion } = useAppearance();
  const app = useVigia();
  const reducedMotion = useReducedMotion();
  const [mapEpoch, setMapEpoch] = useState(0);
  const [tileError, setTileError] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const [showZoneList, setShowZoneList] = useState(false);
  const [zoneQuery, setZoneQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<Level | 'all'>('all');
  const [centerSelected, setCenterSelected] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const revealedId = useRef<string | null>(null);
  const data = app.load.data;
  const labelFor = useCallback((id: string) => zoneLabel({ id }, data || undefined), [data]);
  const mapData = useMemo(() => !data ? null : {
    ...data, features: data.features.map(cell => ({ ...cell, properties: {
      ...cell.properties, label: labelFor(cell.id) + ' · ' + geographicReference(cell),
    } })),
  }, [data, labelFor]);
  const saved = app.favorites.some(item => item.id === app.selected?.properties.subscription_cell);

  const selectWithFeedback = useCallback((id: string, center = false) => {
    setCenterSelected(center);
    setShowZoneList(false);
    Keyboard.dismiss();
    app.selectCell(id);
    const cell = data?.features.find(item => item.id === id);
    if (cell && data) {
      const lv = viewLevel(cell, app.asOf);
      const score = lv !== 'unknown' && cell.properties.index !== null ? `, índice ${cell.properties.index} de 100` : '';
      announceImportant(`Zona seleccionada: ${labelFor(cell.id)}, nivel ${levelLabels[lv].toLowerCase()}${app.channel === 'interno' ? score : ''}.`);
    }
  }, [app, data, labelFor]);

  const sortedCells = useMemo(() => {
    if (!data) return [];
    const q = zoneQuery.trim().toLowerCase();
    return data.features
      .map(cell => ({ cell, level: viewLevel(cell, app.asOf) }))
      .filter(({ cell, level }) => {
        if (levelFilter !== 'all' && level !== levelFilter) return false;
        if (!q) return true;
        const text = (labelFor(cell.id) + ' ' + geographicReference(cell)).toLowerCase();
        return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
          || (app.channel === 'interno' && cell.id.toLowerCase().includes(q));
      })
      .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || labelFor(a.cell.id).localeCompare(labelFor(b.cell.id), 'es', { numeric: true }));
  }, [data, app.asOf, app.channel, labelFor, zoneQuery, levelFilter]);

  const currentIdx = useMemo(
    () => (data && app.selected ? data.features.findIndex(c => c.id === app.selected?.id) : -1),
    [data, app.selected],
  );

  function stepZone(delta: number) {
    if (!data || !data.features.length) return;
    const base = currentIdx >= 0 ? currentIdx : 0;
    const next = (base + delta + data.features.length) % data.features.length;
    selectWithFeedback(data.features[next].id, true);
  }

  const recordPeriod = data && data.metadata.execution_mode !== 'operational';
  return <Screen scrollRef={scrollRef} eyebrow="PREVENCIÓN · RÍO DAMAS" title="Conoce tu zona."
    description={app.dataMode === 'bundled' ? 'Explora las condiciones con ejemplos incluidos.'
      : app.riskSource === 'demo-server' ? 'Sin reconstrucción vigente del motor: se muestran los ejemplos sintéticos del servidor.'
        : 'Consulta las condiciones estimadas de inundación y deslizamiento en tu zona.'}>
    <Card>
      <Label>Amenaza</Label>
      <Segmented<Hazard> label="Tipo de amenaza" value={app.hazard}
        onChange={value => {
          app.setHazard(value);
          announceImportant(value === 'flood' ? 'Amenaza cambiada a Inundación.' : 'Amenaza cambiada a Deslizamiento.');
        }}
        options={[{ value: 'flood', label: 'Inundación' }, { value: 'landslide', label: 'Deslizamiento' }]} />
      <Label>¿Para cuándo quieres consultar?</Label>
      <Segmented<Horizon> label="¿Para cuándo quieres consultar?" value={app.horizon}
        onChange={value => {
          app.setHorizon(value);
          announceImportant(recordPeriod ? `Periodo del registro cambiado a ${value} horas.` : `Consulta para las próximas ${value} horas.`);
        }}
        options={[{ value: 24, label: recordPeriod ? '24 horas del registro' : 'Próximas 24 horas' },
          { value: 6, label: recordPeriod ? '6 horas del registro' : 'Próximas 6 horas' }]} />
      {data && app.channel === 'interno' ? <View style={s.row}>
        <Tag text={app.riskSource === 'operational' ? 'ESTIMACIÓN PREVENTIVA'
          : app.riskSource === 'replay' ? 'RECONSTRUCCIÓN DEL MOTOR'
          : app.riskSource === 'demo-server' ? 'RESPALDO · DEMO DEL SERVIDOR' : 'EJEMPLOS INCLUIDOS'} />
      </View> : null}
    </Card>
    {app.dataMode === 'api' ? <Card>
      <Button label={app.load.refreshing ? 'Actualizando…' : 'Actualizar ahora'} variant="secondary" disabled={app.load.refreshing || app.load.status === 'loading'}
        onPress={() => { app.reload(); announceImportant('Actualizando mapa preventivo.'); }} />
      {data && app.load.error ? <FieldError message={`${app.load.error} Se conserva la captura anterior con su vigencia original.`} /> : null}
    </Card> : null}
    {app.channel === 'interno' && app.riskSource === 'demo-server' && app.load.fallbackReason ? <Body muted>
      Motivo del respaldo: {app.load.fallbackReason}. Para datos reales, deja corriendo api:serve y api:refresh -- --watch.
    </Body> : null}
    {app.load.status === 'loading' ? <Loading /> : null}
    {app.load.status === 'error' ? <Card><Label>No hay información disponible</Label>
      <FieldError message={app.load.error} /><Button label="Volver a intentar" onPress={app.reload} /></Card> : null}
    {data ? <>
      <Card style={{ padding: 12 }}>
        <Label>Elige una zona</Label>
        {!app.selected ? <Body>Selecciona una zona para consultar sus condiciones.</Body> : null}
        {app.favorites.length ? <Button label="Elegir desde Mis zonas" variant="tertiary"
          onPress={() => router.navigate('/favorites')} /> : null}
        <View style={s.row}>
          <Button
            label={showZoneList ? 'Ocultar lista accesible de zonas' : `Elegir zona en lista (${data.features.length})`}
            variant="secondary" tone="utility" expanded={showZoneList}
            hint="Alternativa accesible para seleccionar cualquier celda sin depender del mapa táctil"
            onPress={() => setShowZoneList(v => !v)}
          />
          <Button
            label={showMap ? 'Ocultar mapa interactivo' : 'Mostrar mapa interactivo'}
            variant="secondary" tone="utility" expanded={showMap}
            hint="Oculta o muestra el mapa para evitar quedar dentro del visor cartográfico con lector de pantalla"
            onPress={() => setShowMap(v => !v)}
          />
        </View>
        {showMap ? <>
          <RiskMap paletteVersion={paletteVersion}
            key={mapEpoch}
            data={mapData || data} asOf={app.asOf} selectedId={app.selected?.id || null}
            onSelect={id => selectWithFeedback(id, false)}
            showTiles
            onTileStatus={setTileError}
            reducedMotion={reducedMotion}
            centerSelected={centerSelected}
          />
          {tileError ? <><Body muted>No se pudo cargar el fondo del mapa. Puedes seguir consultando las zonas y sus fichas.</Body>
            <Button label="Reintentar fondo del mapa" variant="tertiary" tone="utility"
              onPress={() => { setTileError(false); setMapEpoch(value => value + 1); }} /></> : null}
        </> : <Body muted>Mapa interactivo oculto. Usa la lista accesible o los botones Anterior y Siguiente para recorrer las {data.features.length} zonas.</Body>}

        {app.selected ? <View style={s.row}>
          <Button label="Zona anterior" variant="tertiary"
            hint="Selecciona la celda anterior de la lista territorial"
            onPress={() => stepZone(-1)} />
          <Button label="Siguiente zona" variant="tertiary"
            hint="Selecciona la siguiente celda de la lista territorial"
            onPress={() => stepZone(1)} />
        </View> : null}

        <View style={[s.row, { paddingHorizontal: 4 }]}>{(['low', 'moderate', 'high', 'unknown'] as Level[]).map(level =>
          <View key={level} style={s.row}
            accessible
            accessibilityLabel={`Color ${level === 'low' ? 'verde' : level === 'moderate' ? 'amarillo' : level === 'high' ? 'rojo' : 'gris'}: nivel ${levelLabels[level].toLowerCase()}`}>
            <View style={{ height: 10, width: 10, borderRadius: 5, backgroundColor: levelColors[level] }} />
            <Text style={{ fontSize: fs(12), color: colors.muted }}>{levelLabels[level]}</Text>
          </View>)}</View>
        <Body muted>Contorno discontinuo: cobertura parcial. Toca una celda en el mapa o usa la lista accesible para ver sus datos.</Body>
      </Card>

      {showZoneList ? <Card>
        <Label>Selector accesible de zonas ({sortedCells.length} de {data.features.length})</Label>
        <Body muted>Elige por número o referencia de ubicación. Las distancias son aproximadas y en línea recta; no son rutas.</Body>
        <TextInput
          style={s.input}
          accessibilityLabel="Buscar zona por referencia"
          placeholder="Buscar zona o referencia"
          placeholderTextColor={colors.muted}
          value={zoneQuery}
          onChangeText={setZoneQuery}
        />
        <Segmented<Level | 'all'> label="Filtrar zonas por nivel" value={levelFilter} onChange={setLevelFilter}
          options={[
            { value: 'all', label: 'Todos' },
            { value: 'high', label: 'Alto' },
            { value: 'moderate', label: 'Intermedio' },
            { value: 'low', label: 'Bajo' },
            { value: 'unknown', label: 'Gris' },
          ]} />
        {sortedCells.length === 0 ? <Body muted>Ninguna zona coincide con ese filtro.</Body> : null}
        <View style={{ gap: 8 }}>
          {sortedCells.map(({ cell, level }) => {
            const isSelected = cell.id === app.selected?.id;
            const partialText = cell.properties.quality.status === 'partial' ? ', cobertura parcial' : '';
            const scoreText = level !== 'unknown' && cell.properties.index !== null ? ` · índice ${cell.properties.index}/100` : '';
            return <Pressable
              key={cell.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${labelFor(cell.id)}, ${geographicReference(cell)}, nivel ${levelLabels[level]}${app.channel === 'interno' ? scoreText : ''}${partialText}`}
              onPress={() => selectWithFeedback(cell.id, true)}
              style={({ pressed }) => [{
                minHeight: 52, padding: 12, borderRadius: 12, borderWidth: isSelected ? 2 : 1,
                borderColor: isSelected ? colors.brand : colors.line,
                backgroundColor: isSelected ? colors.soft : colors.paper,
                gap: 4, opacity: pressed ? 0.8 : 1,
              }]}>
              <View style={s.between}>
                <Text style={{ color: colors.ink, fontSize: fs(14), fontWeight: '700', flexShrink: 1 }}>{labelFor(cell.id)}</Text>
                <Tag text={levelLabels[level].toUpperCase()} background={levelTagBackgrounds[level]} color={levelTextColors[level]} />
              </View>
              <Body muted>{geographicReference(cell)}</Body>
              {app.channel === 'interno' ? <Body muted>Código H3 {cell.id}{scoreText}{partialText}</Body> : partialText ? <Body muted>Cobertura parcial</Body> : null}
            </Pressable>;
          })}
        </View>
      </Card> : null}

      {app.selected ? <View key={app.selected.id} onLayout={event => {
        if (revealedId.current !== app.selected?.id) {
          revealedId.current = app.selected?.id || null;
          scrollRef.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: !reducedMotion });
        }
      }}><CellCard data={data} cell={app.selected} asOf={app.asOf} /></View> : null}
      {app.selected ? <>
        {app.selected.properties.subscription_cell ? (
          saved
            ? <Button label="Zona guardada en Favoritas" variant="secondary" disabled />
            : <Button label="Guardar zona en Favoritas"
                onPress={() => {
                  const id = app.selected?.properties.subscription_cell;
                  if (id) {
                    const name = 'Zona ' + (app.favorites.length + 1);
                    app.saveFavorite(id, name);
                    announceImportant(`${name} guardada en Favoritas.`);
                  }
                }} />
        ) : <Body muted>Esta celda no admite guardar como zona de seguimiento.</Body>}
        <Body muted>Se guarda una zona más amplia en este dispositivo. Vincúlala desde Mis zonas para recibir avisos internos con Vigía abierta.</Body>
      </> : null}
    </> : null}
    <ExplanationPanel embedded />
    <FieldError message={app.favoriteError} />
    <Button label="Ver reportes de toda la provincia" variant="tertiary" onPress={() => router.navigate('/report')} />
    <Body muted>Los avisos internos requieren vincular tus zonas y mantener Vigía abierta. La ausencia de avisos no indica ausencia de peligro.</Body>
  </Screen>;
}
