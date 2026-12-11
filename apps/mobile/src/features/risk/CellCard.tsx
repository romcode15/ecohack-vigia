import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppearance } from '../../state/AppearanceProvider';
import { Body, Card, Disclosure, Label, SectionTitle, Tag, s } from '../../components/ui';
import { formatTime, isExpired, levelColors, levelLabels, levelTagBackgrounds,
  levelTextColors, viewLevel } from '../../domain/risk.ts';
import { dataAge } from '../../domain/presentation.ts';
import { levelAdvice, levelHeadline, periodText, plainReasonText } from '../../domain/zone-summary.ts';
import { geographicReference, zoneLabel, zoneReferenceSource } from '../../domain/zone-reference.ts';
import type { RiskCell, RiskCollection } from '../../domain/risk.ts';
import { colors, fs, themed } from '../../theme';

/**
 * Ficha de una zona. Arriba va lo que la persona necesita (nivel, qué significa y qué hacer);
 * todo lo técnico queda en "Ver datos del cálculo", escrito en palabras sencillas.
 */
export const CellCard = memo(function CellCard({ data, cell, asOf, compact = false }: {
  data: RiskCollection; cell: RiskCell; asOf: string; compact?: boolean;
}) {
  useAppearance();
  const level = viewLevel(cell, asOf);
  const p = cell.properties;
  const meta = data.metadata;
  const operational = meta.execution_mode === 'operational';
  const sources = meta.sources.filter(source => p.source_ids.includes(source.id));
  const modelRain = sources.some(source => ['forecast', 'archived_forecast', 'reanalysis', 'captured_model_series', 'live_model_series'].includes(source.nature));
  const expired = isExpired(cell, asOf);
  const reason = level === 'unknown' ? plainReasonText(p.quality.reason_codes) : '';

  return <Card>
    <View style={[s.between, { alignItems: 'flex-start' }]}>
      <View style={{ flexShrink: 1, gap: 2 }}>
        <SectionTitle>{zoneLabel(cell, data)}</SectionTitle>
        <Body muted>{geographicReference(cell)}</Body>
      </View>
      <Tag text={levelLabels[level].toUpperCase()} background={levelTagBackgrounds[level]} color={levelTextColors[level]} />
    </View>

    {meta.execution_mode === 'historical_replay' ? <Tag text="RECONSTRUCCIÓN EXPLORATORIA" /> : null}
    {meta.execution_mode === 'demo' ? <Tag text="DEMOSTRACIÓN · DATOS SINTÉTICOS" /> : null}
    {expired ? <Tag text="ESTIMACIÓN VENCIDA · NO ES UN NIVEL ACTUAL" background={colors.amber} color={colors.amberText} /> : null}

    <View style={[styles.summary, { borderLeftColor: levelColors[level], backgroundColor: levelTagBackgrounds[level] }]}
      accessibilityLiveRegion="polite">
      <Text accessibilityRole="header" style={[styles.headline, { color: levelTextColors[level] }]}>
        {levelHeadline(level, meta.hazard)}
      </Text>
      <Text style={styles.period}>{periodText(meta.horizon_hours, operational)}</Text>
      <Text style={styles.advice}>
        {level === 'unknown' ? 'No hay estimación vigente suficiente. ' : ''}{levelAdvice(level, meta.hazard)}{reason ? ' ' + reason : ''}
      </Text>
    </View>

    {p.quality.status === 'partial' ? <>
      <Tag text="ESTIMACIÓN PARCIAL" />
      <Body>Solo tenemos datos de una parte de esta zona. En el resto no sabemos el nivel.</Body>
    </> : null}
    {expired ? <Body>Esta información ya venció. Toca "Actualizar ahora" para ver la más reciente.</Body> : null}

    <Body muted>
      {dataAge(p.calculated_at, asOf)}{p.valid_until ? ' · Válido hasta: ' + formatTime(p.valid_until) : ''}
    </Body>
    <Body muted>Es una estimación automática con lluvia pronosticada. No garantiza seguridad.</Body>

    {!compact ? <Disclosure title="Ver datos del cálculo">
      <View style={styles.group}>
        <Label>De dónde salen los datos</Label>
        {modelRain ? <Body muted>Lluvia estimada por modelos, no medición local de estación: viene de pronósticos meteorológicos, no de un pluviómetro en la zona.</Body> : null}
        <Body muted>{sources.length ? 'Fuentes: ' + sources.map(source => source.provider).join(' · ') + '.' : 'No hay fuentes suficientes para esta zona.'}</Body>
        {meta.operational_context ? <Body muted>Hora de emisión meteorológica desconocida: no sabemos a qué hora se publicó el pronóstico; usamos la versión más reciente que se descargó.</Body> : null}
        {meta.parameters.provisional ? <>
          <Tag text="PARÁMETROS PROVISIONALES" />
          <Body muted>El método todavía se está ajustando, por eso los resultados pueden cambiar.</Body>
        </> : null}
      </View>

      <View style={styles.group}>
        <Label>Puntaje de la zona</Label>
        <Body muted>{level === 'unknown'
          ? 'Sin puntaje para esta zona.'
          : `${p.index} de 100. Sirve para comparar zonas; no es la probabilidad de que ocurra algo.`}</Body>
        {p.last_known ? <Body muted>Antes de vencer, esta zona estaba en nivel {levelLabels[p.last_known.level].toLowerCase()} (hasta el {formatTime(p.last_known.valid_until)}). No es el nivel actual.</Body> : null}
      </View>

      <View style={styles.group}>
        <Label>Fechas</Label>
        <Body muted>
          Datos desde: {formatTime(meta.reference_time)}{'\n'}
          Cubre hasta: {formatTime(meta.forecast_window.end)}{'\n'}
          Calculado: {formatTime(p.calculated_at)}
        </Body>
      </View>

      <View style={styles.group}>
        <Label>Ubicación</Label>
        <Body muted>La distancia se mide en línea recta desde el centro de Alluriquín ({zoneReferenceSource.provider}). No es una ruta ni una dirección exacta.</Body>
      </View>

      <View style={styles.group}>
        <Label>Para soporte técnico</Label>
        <Text style={styles.tech}>
          Código de zona: {cell.id}{'\n'}
          Cálculo: {meta.run_id}
          {p.hydrology ? '\nTramos del río: ' + p.hydrology.reach_ids.join(', ') + '\nCuencas: ' + p.hydrology.catchment_ids.join(', ') : ''}
          {'\n'}Referencia: {zoneReferenceSource.uri}
        </Text>
        <Text style={styles.tech}>{meta.notice}</Text>
      </View>
    </Disclosure> : null}
  </Card>;
});

const styles = themed(() => StyleSheet.create({
  summary: { borderLeftWidth: 5, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  headline: { fontSize: fs(18), lineHeight: fs(24), fontWeight: '800' },
  period: { color: colors.ink, fontSize: fs(14), lineHeight: fs(20), fontWeight: '600' },
  advice: { color: colors.ink, fontSize: fs(15), lineHeight: fs(22) },
  group: { gap: 6, paddingTop: 4 },
  tech: { color: colors.muted, fontSize: fs(12), lineHeight: fs(18) },
}));
