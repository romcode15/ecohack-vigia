import { useState } from 'react';
import { router } from 'expo-router';
import { Body, Button, Card, FieldError, Label, Screen, SectionTitle, Tag } from '../../components/ui';
import { receiptLabels } from '../../domain/report-receipts.ts';
import { formatTime } from '../../domain/risk.ts';
import { reportLabels } from '../../domain/reports.ts';
import { useInternalNotices } from '../../state/InternalNoticesProvider';

export default function MyReportsScreen() {
  const state = useInternalNotices(), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  return <Screen eyebrow="SEGUIMIENTO PRIVADO" title="Mis reportes." description="Consulta el resultado de los reportes enviados desde este dispositivo. No necesitas iniciar sesión.">
    <Button label="Volver a Reportar" variant="tertiary" onPress={() => router.navigate('/report')} />
    <FieldError message={state.reportError || error} />
    {!state.tracking ? <Card><Body>El comprobante se guardará al preparar tu próximo reporte. Los reportes anteriores sin comprobante no pueden recuperarse por su código público.</Body></Card> : <>
      <Button label={state.loading ? 'Consultando mis reportes…' : 'Actualizar mis reportes'} variant="secondary" disabled={state.loading} onPress={() => { void state.refreshReports(); }} />
      {state.reports?.reports.length === 0 ? <Card><Body>Todavía no hay reportes asociados a este comprobante.</Body></Card> : null}
      {state.reports?.reports.map(r => <Card key={r.report_id}>
        <Tag text={receiptLabels[r.publication_status].toUpperCase()} />
        <SectionTitle>{reportLabels[r.hazard]}</SectionTitle>
        <Body>Recibido: {formatTime(r.received_at)} (Ecuador)</Body>
        {r.publication_status === 'approved' ? <Body>El contenido está aprobado para publicar. Esto no confirma que el incidente haya ocurrido.</Body> : null}
        {r.reason ? <Body>Motivo: {r.reason}</Body> : null}
        <Body muted>Código de recepción: {r.report_id}</Body>
      </Card>)}
      <Body muted>Se muestran hasta 50 reportes de los últimos 30 días. Las respuestas conservadas pueden cambiar tras una nueva revisión.</Body>
      <Card><Label>Comprobante del dispositivo</Label>
        <Body muted>Borrar el seguimiento impide volver a consultar este historial con el comprobante actual. Los reportes publicados se conservan.</Body>
        <Button label="Borrar seguimiento de mis reportes" variant="tertiary" danger disabled={busy} onPress={async () => {
          setBusy(true); setError(null); try { await state.forgetReports(); } catch { setError('No se pudo confirmar el borrado del seguimiento. Intenta nuevamente.'); } finally { setBusy(false); }
        }} />
      </Card>
    </>}
  </Screen>;
}
