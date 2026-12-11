import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { announceImportant, Body, Button, Card, Empty, Label, Loading, Screen, Tag } from '../../components/ui';
import { explainSelection } from '../../domain/assistant.ts';
import type { Explanation, GuidedQuestion } from '../../domain/assistant.ts';
import { contextKey, formatTime } from '../../domain/risk.ts';
import { geographicReference, zoneLabel } from '../../domain/zone-reference.ts';
import { useVigia } from '../../state/AppProvider';
import { colors } from '../../theme';

export function ExplanationPanel({ embedded = false }: { embedded?: boolean }) {
  const { load, selected, asOf } = useVigia();
  const [history, setHistory] = useState<(Explanation & { displayZone: string })[]>([]);
  const data = load.data;
  const currentContext = data && selected ? contextKey(data, selected.id) : null;
  function ask(question: GuidedQuestion) {
    if (!data || !selected) return;
    const answer = explainSelection(data, selected, asOf, question);
    const displayZone = zoneLabel(selected, data) + ' · ' + geographicReference(selected);
    setHistory(items => [{ ...answer, displayZone }, ...items].slice(0, 10));
    announceImportant(displayZone + ': ' + answer.text);
  }
  return <View style={{ gap: 12 }}>
    {!embedded && load.status === 'loading' ? <Loading /> : null}
    {data && selected ? <>
      <Button label="¿Qué muestra esta zona?" variant="secondary" onPress={() => ask('status')}
        hint="Recibe una explicación del nivel de riesgo estimado para la celda seleccionada" />
      <Button label="Ver fuentes y vigencia" variant="tertiary" onPress={() => ask('sources')}
        hint="Recibe información sobre las fuentes de datos y hasta cuándo es válida la estimación" />
    </> : !embedded && data ? <>
      <Empty title="No hay una selección disponible.">Vuelve al Mapa y elige una celda en el mapa o en la lista accesible para consultarla aquí.</Empty>
      <Button label="Ir al Mapa" variant="tertiary" onPress={() => router.navigate('/')} />
    </> : !embedded && load.status !== 'loading' ? <Empty title="No hay una selección disponible.">{load.error || 'Elige una celda en el mapa.'}</Empty> : null}
    {history.length > 0 ? <Button label="Limpiar conversación local" variant="tertiary" onPress={() => {
      setHistory([]);
      announceImportant('Conversación local limpiada.');
    }} /> : null}
    {history.map((answer, index) => <Card key={answer.context + ':' + index}
      style={index === 0 ? { borderColor: colors.ink, borderWidth: 2 } : undefined}>
      <View accessibilityLiveRegion={index === 0 ? 'polite' : 'none'} style={{ gap: 10 }}>
        {answer.context === currentContext ? <Tag text="RESPUESTA GUARDADA" />
          : <Tag text="OTRA SELECCIÓN · RESPUESTA ANTERIOR" background={colors.errorBg} color={colors.error} />}
      <Label>{answer.displayZone} · {answer.hazard} · {answer.horizon} h</Label>
      <Body muted>Esta respuesta pertenece a la selección hecha en esa consulta; no cambia al elegir otra zona.</Body>
        <Body muted>Referencia: {formatTime(answer.referenceTime)}{'\n'}Cálculo: {formatTime(answer.calculatedAt)}{'\n'}Vigente hasta: {formatTime(answer.validUntil)}{'\n'}Consultado al: {formatTime(answer.asOf)}</Body>
        <Body>{answer.text}</Body>
        <Body muted>La respuesta conserva los datos de esa consulta. La ficha superior muestra la selección actual.</Body>
      </View>
    </Card>)}
    <Body muted>Vigía no evalúa rutas ni decide si un viaje es seguro. La prevención exploratoria cubre sectores del Damas; los reportes abarcan la provincia.</Body>
  </View>;
}

export default function AssistantScreen() {
  return <Screen eyebrow="CONSULTA" title="Entender la estimación."><ExplanationPanel /></Screen>;
}
