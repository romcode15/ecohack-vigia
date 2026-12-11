import { memo } from 'react';
import { View } from 'react-native';
import { Body, Card, Disclosure, Label, SectionTitle, Tag, s } from '../../components/ui';
import { formatTime, hazardLabels, isExpired, levelLabels, levelTagBackgrounds,
  levelTextColors, reasonLabels, viewLevel } from '../../domain/risk.ts';
import { dataAge, horizonText } from '../../domain/presentation.ts';
import { geographicReference, zoneLabel, zoneReferenceSource } from '../../domain/zone-reference.ts';
import type { RiskCell, RiskCollection } from '../../domain/risk.ts';
import { colors } from '../../theme';

export const CellCard = memo(function CellCard({ data, cell, asOf, compact = false }: {
  data: RiskCollection; cell: RiskCell; asOf: string; compact?: boolean;
}) {
  const level = viewLevel(cell, asOf);
  const p = cell.properties;
  const sources = data.metadata.sources.filter(source => p.source_ids.includes(source.id));
  const modelRain = sources.some(source => ['forecast', 'archived_forecast', 'reanalysis', 'captured_model_series', 'live_model_series'].includes(source.nature));
  return <Card>
    <View style={s.between}><Label>ESTIMACIÓN DE LA ZONA</Label>
      <Tag text={levelLabels[level].toUpperCase()} background={levelTagBackgrounds[level]} color={levelTextColors[level]} />
    </View>
    <SectionTitle>{zoneLabel(cell, data)}</SectionTitle>
    <Body>{geographicReference(cell)}</Body>
    <Body muted>Distancia aproximada en línea recta; no es una ruta.</Body>
    <Body>{hazardLabels[data.metadata.hazard]} · {horizonText(data)}</Body>
    <Tag text={data.metadata.execution_mode === 'historical_replay' ? 'RECONSTRUCCIÓN EXPLORATORIA'
      : data.metadata.execution_mode === 'demo' ? 'DEMOSTRACIÓN · DATOS SINTÉTICOS' : 'ESTIMACIÓN DEL SISTEMA'} />
    {isExpired(cell, asOf) ? <Tag text="ESTIMACIÓN VENCIDA · NO ES UN NIVEL ACTUAL" background={colors.amber} color={colors.amberText} /> : null}
    {level === 'unknown' ? <Body>No hay estimación vigente suficiente. {p.quality.reason_codes.map(code => reasonLabels[code] || code).join('. ')}</Body> : null}
    {p.quality.status === 'partial' ? <><Tag text="ESTIMACIÓN PARCIAL" /><Body>Solo parte de esta zona tiene estimación; el resto no se considera de nivel bajo.</Body></> : null}
    {data.metadata.parameters.provisional ? <Tag text="PARÁMETROS PROVISIONALES" /> : null}
    <Body muted>{dataAge(p.calculated_at, asOf)}{p.valid_until ? '\nVigencia del cálculo hasta: ' + formatTime(p.valid_until) + ' (Ecuador)' : ''}</Body>
    <Body muted>{modelRain ? 'Lluvia estimada por modelos, no medición local de estación. ' : ''}{sources.length ? 'Fuentes: ' + sources.map(source => source.provider).join(' · ') : 'Sin fuentes suficientes para esta zona.'}</Body>
    {data.metadata.operational_context ? <Body muted>Hora de emisión meteorológica desconocida. La captura reciente no garantiza que el modelo haya cambiado.</Body> : null}
    <Body muted>La prevención cubre sectores del río Damas. El nivel estima condiciones; no garantiza seguridad.</Body>
    {!compact ? <Disclosure title="Ver datos del cálculo">
      <Body>Índice orientativo: {level === 'unknown' ? 'no disponible' : `${p.index} de 100`}. No es una probabilidad de ocurrencia.</Body>
      <Body muted>Referencia: {formatTime(data.metadata.reference_time)} (Ecuador){'\n'}Cálculo: {formatTime(p.calculated_at)}{'\n'}Ventana hasta: {formatTime(data.metadata.forecast_window.end)}</Body>
      <Body muted>Ubicación orientativa desde el punto de Alluriquín en {zoneReferenceSource.provider} hasta el centro aproximado de la zona. Fuente: {zoneReferenceSource.uri}. No identifica un barrio ni una dirección exacta.</Body>
      <Body muted>Celda: {cell.id}. Ejecución: {data.metadata.run_id}.</Body>
      {p.last_known ? <Body muted>Contexto anterior: {levelLabels[p.last_known.level]}, vencido el {formatTime(p.last_known.valid_until)}. No es la estimación actual.</Body> : null}
      {p.hydrology ? <Body muted>Tramos: {p.hydrology.reach_ids.join(', ')}. Cuencas: {p.hydrology.catchment_ids.join(', ')}.</Body> : null}
      <Body muted>{data.metadata.notice}</Body>
    </Disclosure> : null}
  </Card>;
});
