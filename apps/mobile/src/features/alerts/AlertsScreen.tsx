import { Body, Card, Empty, Label, Screen, Tag } from '../../components/ui';

export default function AlertsScreen() {
  return <Screen eyebrow="COMUNICACIÓN · SEGUIMIENTO" title="Avisos con trazabilidad."
    description="Los avisos del modelo y los reportes revisados tendrán historiales separados.">
    <Empty title="Todavía no hay un servicio de avisos conectado.">
      Esta base no solicita permisos ni envía notificaciones. La ausencia de mensajes no indica ausencia de peligro.
    </Empty>
    <Card><Label>Del modelo preventivo</Label><Tag text="PENDIENTE DE INTEGRACIÓN" />
      <Body>Próximas 24 h: nivel alto, y nivel intermedio opcional. Próximas 6 h: nivel alto prioritario. Los textos usarán plantillas revisadas.</Body>
      <Body muted>El cálculo y los avisos preventivos no dependerán de la disponibilidad de coordinación.</Body>
    </Card>
    <Card><Label>De reportes ciudadanos</Label>
      <Body>Revisión de reportes: sin coordinación en este momento.</Body>
      <Body muted>Solo una revisión humana y evidencia vigente podrán habilitar los avisos previstos. Un análisis automático de coherencia no confirma un incidente.</Body>
    </Card>
  </Screen>;
}
