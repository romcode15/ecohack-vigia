import { memo } from 'react';
import { Text, View } from 'react-native';
import { Body, Card, Divider, Label, SectionTitle, Tag, s } from '../../components/ui';
import {
  formatTime, hazardLabels, isExpired, levelLabels,
  levelTagBackgrounds, levelTextColors, reasonLabels, viewLevel,
} from '../../domain/risk.ts';
import type { RiskCell, RiskCollection } from '../../domain/risk.ts';
import { colors } from '../../theme';

export const CellCard = memo(function CellCard({ data, cell, asOf, compact = false }: {
  data: RiskCollection; cell: RiskCell; asOf: string; compact?: boolean;
}) {
  const level = viewLevel(cell, asOf);
  const p = cell.properties;
  return <Card>
    <View style={s.between}><Label>ZONA CONSULTADA</Label>
      <Tag text={levelLabels[level].toUpperCase()}
        background={levelTagBackgrounds[level]} color={levelTextColors[level]} />
    </View>
    <SectionTitle>{p.label}</SectionTitle>
    <Body muted>{hazardLabels[data.metadata.hazard]} · próximas {data.metadata.horizon_hours} horas</Body>
    {level !== 'unknown' ? <>
      <View accessible accessibilityLabel={`Índice orientativo ${p.index} de 100`} style={s.row}>
        <Text style={{ fontFamily: 'SpaceMono', fontSize: 36, color: levelTextColors[level] }}>{p.index}</Text>
        <Body muted>/ 100 · índice orientativo</Body>
      </View>
      <Body muted>A mayor valor, mayor exposición estimada. No indica probabilidad de ocurrencia.</Body>
    </> : <>
      {isExpired(cell, asOf)
        ? <Tag text="ESTIMACIÓN VENCIDA" background={colors.amber} color={colors.amberText} />
        : <Body>{p.quality.reason_codes.map(code => reasonLabels[code] || code).join('. ')}</Body>}
    </>}
    {p.quality.status === 'partial' ? <Tag text="ESTIMACIÓN PARCIAL" /> : null}
    <Divider />
    <Body muted>Cálculo: {formatTime(p.calculated_at)}{p.valid_until ? '\nVigente hasta: ' + formatTime(p.valid_until) : ''}</Body>
    {!compact ? <>
      {p.last_known ? <Body muted>Contexto anterior: nivel {levelLabels[p.last_known.level].toLowerCase()}, vencido el {formatTime(p.last_known.valid_until)}. No es la estimación actual.</Body> : null}
      {p.hydrology ? <Body muted>Tramo de referencia: {p.hydrology.reach_ids.join(', ')}.</Body> : null}
      <Body muted>{data.metadata.sources.filter(source => p.source_ids.includes(source.id)).map(source => source.provider).join(' · ')}</Body>
      {data.metadata.parameters.provisional ? <Tag text="PARÁMETROS PROVISIONALES" /> : null}
    </> : null}
  </Card>;
});
