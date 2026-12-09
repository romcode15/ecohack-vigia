import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { announceImportant, Body, Button, Card, Empty, Label, Loading, Screen, Tag } from '../../components/ui';
import { explainSelection } from '../../domain/assistant.ts';
import type { Explanation, GuidedQuestion } from '../../domain/assistant.ts';
import { contextKey, formatTime } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { CellCard } from '../risk/CellCard';
import { colors } from '../../theme';

export default function AssistantScreen() {
  const { load, selected, asOf } = useVigia();
  const [history, setHistory] = useState<Explanation[]>([]);
  const data = load.data;
  const currentContext = data && selected ? contextKey(data, selected.id) : null;
  function ask(question: GuidedQuestion) {
    if (!data || !selected) return;
    const answer = explainSelection(data, selected, asOf, question);
    setHistory(items => [answer, ...items].slice(0, 10));
    announceImportant(answer.zone + ': ' + answer.text);
  }
  return <Screen eyebrow="CONSULTA · DATOS EXPLICADOS" title="Entender la estimación."
    description="Consulta la zona seleccionada en el mapa o desde una favorita. Esta versión responde con plantillas, sin un modelo de lenguaje.">
    {load.status === 'loading' ? <Loading /> : null}
    {data && selected ? <>
      <CellCard data={data} cell={selected} asOf={asOf} compact />
      <Button label="¿Qué muestra esta zona?" onPress={() => ask('status')}
        hint="Recibe una explicación del nivel de riesgo estimado para la celda seleccionada" />
      <Button label="Ver fuentes y vigencia" secondary onPress={() => ask('sources')}
        hint="Recibe información sobre las fuentes de datos y hasta cuándo es válida la estimación" />
    </> : data ? <>
      <Empty title="No hay una selección disponible.">Vuelve al Mapa y elige una celda en el mapa o en la lista accesible para consultarla aquí.</Empty>
      <Button label="Ir al Mapa" secondary onPress={() => router.navigate('/')} />
    </> : load.status !== 'loading' ? <Empty title="No hay una selección disponible.">{load.error || 'Elige una celda en el mapa.'}</Empty> : null}
    {history.length > 0 ? <Button label="Limpiar conversación local" secondary onPress={() => {
      setHistory([]);
      announceImportant('Conversación local limpiada.');
    }} /> : null}
    {history.map((answer, index) => <Card key={answer.context + ':' + index}
      style={index === 0 ? { borderColor: colors.ink, borderWidth: 2 } : undefined}>
      <View accessibilityLiveRegion={index === 0 ? 'polite' : 'none'} style={{ gap: 10 }}>
        {answer.context === currentContext ? <Tag text="RESPUESTA GUARDADA" />
          : <Tag text="OTRA SELECCIÓN · RESPUESTA ANTERIOR" background={colors.errorBg} color={colors.error} />}
        <Label>{answer.zone} · {answer.hazard} · {answer.horizon} h</Label>
        <Body muted>Referencia: {formatTime(answer.referenceTime)}{'\n'}Cálculo: {formatTime(answer.calculatedAt)}{'\n'}Vigente hasta: {formatTime(answer.validUntil)}{'\n'}Consultado al: {formatTime(answer.asOf)}</Body>
        <Body>{answer.text}</Body>
        <Body muted>La respuesta conserva los datos de esa consulta. La ficha superior muestra la selección actual.</Body>
      </View>
    </Card>)}
    <Body muted>Vigía no evalúa rutas ni decide si un viaje es seguro. El piloto cubre Santo Domingo de los Tsáchilas; fuera de esa cobertura no ofrece estimaciones.</Body>
  </Screen>;
}
