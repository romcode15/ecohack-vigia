import { View } from 'react-native';
import { Body, Label, Tag } from './ui';
import { attentionLabels, effectLabels } from '../domain/incidents.ts';
import type { PublicIncident } from '../domain/incidents.ts';
import { formatTime } from '../domain/risk.ts';
import { useAppearance } from '../state/AppearanceProvider';

export function IncidentSummary({ incident }: { incident: PublicIncident }) {
  useAppearance();
  const current = Date.parse(incident.valid_until) > Date.now() && incident.validity === 'current';
  return <View style={{ gap: 8 }}>
    <Label>{effectLabels[incident.effect]}</Label>
    <Tag text="REPORTE CIUDADANO REVISADO POR COORDINACIÓN" />
    <Body>{attentionLabels[incident.attention]} · {current ? 'Evidencia vigente' : 'Sin confirmación reciente'}</Body>
    <Body muted>Evidencia: {formatTime(incident.evidence_at)}{'\n'}Revisión: {formatTime(incident.reviewed_at)}{'\n'}Vigencia de evidencia: {formatTime(incident.valid_until)}</Body>
    <Body muted>La revisión no certifica el hecho en terreno. Vencido no significa resuelto ni seguro. Los plazos son provisionales.</Body>
  </View>;
}
