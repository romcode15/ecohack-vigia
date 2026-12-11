import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { announceImportant, Body, Button, Card, Empty, Loading, Screen, SectionTitle, Tag } from '../../components/ui';
import { explainSelection } from '../../domain/assistant.ts';
import type { GuidedQuestion } from '../../domain/assistant.ts';
import { contextKey, formatTime, hazardLabels, viewLevel } from '../../domain/risk.ts';
import { plainExplanation, plainSources } from '../../domain/zone-summary.ts';
import { geographicReference, zoneLabel } from '../../domain/zone-reference.ts';
import { useVigia } from '../../state/AppProvider';
import { colors } from '../../theme';
import { useAppearance } from '../../state/AppearanceProvider';

type Answer = { context: string; question: GuidedQuestion; zone: string; lines: string[] };

/**
 * Explicación en palabras simples de la zona elegida. Muestra una sola respuesta a la vez.
 * La respuesta es una copia de esa consulta: si luego cambia la selección, se avisa en lugar de cambiarla sola.
 */
export function ExplanationPanel({ embedded = false }: { embedded?: boolean }) {
  useAppearance();
  const { load, selected, asOf } = useVigia();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const data = load.data;
  const currentContext = data && selected ? contextKey(data, selected.id) : null;

  function ask(question: GuidedQuestion) {
    if (!data || !selected) return;
    const snapshot = explainSelection(data, selected, asOf, question);
    const cell = data.features.find(item => item.id === selected.id) || selected;
    const p = cell.properties;
    const meta = data.metadata;
    const providers = meta.sources.filter(source => p.source_ids.includes(source.id)).map(source => source.provider);
    const lines = question === 'status'
      ? plainExplanation({
        level: viewLevel(cell, asOf), hazard: meta.hazard, hours: meta.horizon_hours,
        operational: meta.execution_mode === 'operational', partial: p.quality.status === 'partial',
        reasons: p.quality.reason_codes,
      })
      : plainSources(providers, p.valid_until, formatTime);
    if (meta.execution_mode === 'demo') lines.unshift('Son datos de ejemplo, no información real.');
    if (meta.execution_mode === 'historical_replay') lines.unshift('Es una reconstrucción de prueba, no un pronóstico actual.');
    const zone = `${zoneLabel(cell, data)} · ${geographicReference(cell)} · ${hazardLabels[meta.hazard]} · ${meta.horizon_hours} h`;
    setAnswer({ context: snapshot.context, question, zone, lines });
    announceImportant(lines[0]);
  }

  const stale = answer && answer.context !== currentContext;
  return <View style={{ gap: 12 }}>
    {!embedded && load.status === 'loading' ? <Loading /> : null}
    {data && selected ? <>
      <Button label="¿Qué muestra esta zona?" variant="secondary" onPress={() => ask('status')}
        hint="Explica en palabras simples el nivel de la zona elegida" />
      <Button label="¿De dónde salen los datos?" variant="tertiary" onPress={() => ask('sources')}
        hint="Explica qué datos usa Vigía y hasta cuándo sirve el cálculo" />
    </> : !embedded && data ? <>
      <Empty title="No hay una zona elegida.">Vuelve a Inicio y elige una zona en el mapa o en la lista.</Empty>
      <Button label="Ir a Inicio" variant="tertiary" onPress={() => router.navigate('/')} />
    </> : !embedded && load.status !== 'loading' ? <Empty title="No hay una zona elegida.">{load.error || 'Elige una zona en el mapa.'}</Empty> : null}

    {answer ? <Card style={stale ? undefined : { borderColor: colors.brand, borderWidth: 2 }}>
      <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
        {stale ? <>
          <Tag text="OTRA SELECCIÓN · RESPUESTA ANTERIOR" background={colors.errorBg} color={colors.error} />
          <Body>Cambiaste de zona, amenaza o periodo. Esta explicación es de tu selección anterior; toca de nuevo el botón para ver la actual.</Body>
        </> : null}
        <SectionTitle>{answer.question === 'status' ? '¿Qué muestra esta zona?' : '¿De dónde salen los datos?'}</SectionTitle>
        <Body muted>{answer.zone}</Body>
        {answer.lines.map((line, index) => <Body key={index}>{line}</Body>)}
        <Button label="Cerrar explicación" variant="tertiary" onPress={() => setAnswer(null)} />
      </View>
    </Card> : null}
  </View>;
}

export default function AssistantScreen() {
  return <Screen eyebrow="CONSULTA" title="Entender la estimación."><ExplanationPanel /></Screen>;
}
