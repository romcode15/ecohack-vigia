import { useState } from 'react';
import { Body, Button, Card, Empty, Label, Loading, Screen, Tag } from '../../components/ui';
import { explainSelection } from '../../domain/assistant.ts';
import type { Explanation, GuidedQuestion } from '../../domain/assistant.ts';
import { contextKey, formatTime } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { CellCard } from '../risk/CellCard';

export default function AssistantScreen() {
  const { load, selected, asOf } = useVigia();
  const [history, setHistory] = useState<Explanation[]>([]);
  const data = load.data;
  const currentContext = data && selected ? contextKey(data, selected.id) : null;
  function ask(question: GuidedQuestion) {
    if (data && selected) setHistory(items => [explainSelection(data, selected, asOf, question), ...items].slice(0, 10));
  }
  return <Screen eyebrow="CONSULTA · DATOS EXPLICADOS" title="Entender la estimación."
    description="Consulta la zona seleccionada en el mapa o desde una favorita. Esta versión responde con plantillas, sin un modelo de lenguaje.">
    {load.status === 'loading' ? <Loading /> : null}
    {data && selected ? <>
      <CellCard data={data} cell={selected} asOf={asOf} compact />
      <Button label="¿Qué muestra esta zona?" onPress={() => ask('status')} />
      <Button label="Ver fuentes y vigencia" secondary onPress={() => ask('sources')} />
    </> : load.status !== 'loading' ? <Empty title="No hay una selección disponible.">{load.error || 'Elige una celda en el mapa.'}</Empty> : null}
    {history.map((answer, index) => <Card key={answer.context + ':' + index}>
      <Tag text={answer.context === currentContext ? 'RESPUESTA GUARDADA' : 'OTRA SELECCIÓN · RESPUESTA ANTERIOR'} />
      <Label>{answer.zone} · {answer.hazard} · {answer.horizon} h</Label>
      <Body muted>Referencia: {formatTime(answer.referenceTime)}{'\n'}Cálculo: {formatTime(answer.calculatedAt)}{'\n'}Vigente hasta: {formatTime(answer.validUntil)}{'\n'}Consultado al: {formatTime(answer.asOf)}</Body>
      <Body>{answer.text}</Body>
      <Body muted>La respuesta conserva los datos de esa consulta. La ficha superior muestra la selección actual.</Body>
    </Card>)}
    {history.length ? <Button label="Limpiar conversación local" secondary onPress={() => setHistory([])} /> : null}
    <Body muted>Vigía no evalúa rutas ni decide si un viaje es seguro. El piloto cubre Santo Domingo de los Tsáchilas; fuera de esa cobertura no ofrece estimaciones.</Body>
  </Screen>;
}
