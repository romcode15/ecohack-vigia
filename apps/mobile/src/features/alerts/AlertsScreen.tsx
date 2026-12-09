import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Body, Button, Card, Empty, Label, Screen, Tag } from '../../components/ui';
import { formatTime, hazardLabels, levelColors, levelLabels } from '../../domain/risk.ts';
import type { Hazard, Level } from '../../domain/risk.ts';
import { loadActiveAlerts } from '../../services/risk-repository';
import type { ActiveAlerts } from '../../services/risk-repository';
import { useVigia } from '../../state/AppProvider';
import { colors } from '../../theme';
import { useForegroundRefresh } from '../../state/useForegroundRefresh';

type AlertsState =
  | { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; result: ActiveAlerts };

export default function AlertsScreen() {
  const app = useVigia();
  const server = app.dataMode === 'api' ? app.serverUrl ?? app.apiUrl : null;
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<AlertsState>({ status: 'loading' });
  useForegroundRefresh(() => setRevision(value => value + 1), !!server);

  useEffect(() => {
    if (!server) return;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    setState({ status: 'loading' });
    loadActiveAlerts(server, controller.signal)
      .then(result => { if (active) setState({ status: 'ready', result }); })
      .catch(error => {
        if (!active) return;
        setState({ status: 'error', error: controller.signal.aborted
          ? 'La consulta de avisos tardó demasiado. Revisa la conexión y vuelve a intentar.'
          : error instanceof Error ? error.message : 'No se pudieron consultar los avisos.' });
      })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [server, revision]);

  return <Screen eyebrow="COMUNICACIÓN · SEGUIMIENTO" title="Avisos con trazabilidad."
    description="Los avisos del modelo y los reportes revisados tendrán historiales separados.">
    {!server ? <Empty title="Los avisos necesitan el servidor.">
      Con ejemplos incluidos no hay un servicio de avisos. Elige Servidor Vigía en Favoritas para consultar el estado real.
    </Empty> : state.status === 'loading' ? <Card>
      <ActivityIndicator color={colors.ink} /><Body muted>Consultando avisos activos…</Body>
    </Card> : state.status === 'error' ? <Card>
      <Label>No se pudo consultar</Label><Body>{state.error}</Body>
      <Button label="Volver a intentar" onPress={() => setRevision(value => value + 1)} />
    </Card> : state.result.alerts.length === 0 ? <Card>
      <Tag text="EMISIÓN DE AVISOS NO HABILITADA" />
      <Body>{state.result.notice}</Body>
      <Body muted>Consultado: {formatTime(state.result.generatedAt)}{'\n'}La ausencia de avisos no indica ausencia de peligro.</Body>
      <Button label="Actualizar" secondary onPress={() => setRevision(value => value + 1)} />
    </Card> : state.result.alerts.map((alert, index) => {
      const level = (alert.level in levelLabels ? alert.level : 'unknown') as Level;
      return <Card key={index}>
        <Tag text={levelLabels[level].toUpperCase()} background={levelColors[level] + '20'} color={levelColors[level]} />
        <Label>{hazardLabels[alert.hazard as Hazard] || alert.hazard} · {alert.zone}</Label>
        <Body muted>Emitido: {formatTime(alert.issued_at)}</Body>
      </Card>;
    })}
    <Card><Label>Del modelo preventivo</Label><Tag text="REGLAS EN REVISIÓN" />
      <Body>Próximas 24 h: nivel alto, y nivel intermedio opcional. Próximas 6 h: nivel alto prioritario. Los textos usarán plantillas revisadas.</Body>
      <Body muted>El cálculo y los avisos preventivos no dependerán de la disponibilidad de coordinación.</Body>
    </Card>
    <Card><Label>De reportes ciudadanos</Label>
      <Body>Revisión de reportes: sin coordinación en este momento.</Body>
      <Body muted>Solo una revisión humana y evidencia vigente podrán habilitar los avisos previstos. Un análisis automático de coherencia no confirma un incidente.</Body>
    </Card>
  </Screen>;
}
