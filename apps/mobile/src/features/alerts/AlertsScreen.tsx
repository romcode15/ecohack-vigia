import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Body, Button, Card, Disclosure, Empty, FieldError, Label, Loading, Screen, Tag } from '../../components/ui';
import type { Alert, AlertDetail, AlertPage } from '../../domain/alerts.ts';
import { formatTime, hazardLabels, levelLabels } from '../../domain/risk.ts';
import { IncidentSummary } from '../../components/IncidentSummary';
import { effectLabels } from '../../domain/incidents.ts';
import { useVigia } from '../../state/AppProvider';
import { useForegroundRefresh } from '../../state/useForegroundRefresh';
import { useAppearance } from '../../state/AppearanceProvider';

export default function AlertsScreen() {
  useAppearance();
  const app = useVigia(), sync = app.installationSync;
  const params = useLocalSearchParams<{ event?: string }>();
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AlertPage | null>(null);
  const [detail, setDetail] = useState<AlertDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const sequence = useRef(0), latest = useRef(sync);
  latest.current = sync;
  const enabled = sync.enabled && !sync.revocationPending && sync.canConnect && sync.status === 'synced';
  const focused = useRef(false);
  useFocusEffect(useCallback(() => { focused.current = true; setRevision(v => v + 1); return () => { focused.current = false; sequence.current++; }; }, []));
  useForegroundRefresh(() => { if (focused.current) setRevision(v => v + 1); }, enabled, 300_000);
  useEffect(() => {
    const ticket = ++sequence.current;
    setPage(null); setDetail(null); setError(null);
    if (!enabled || !focused.current) { setLoading(false); return; }
    setLoading(true);
    (params.event ? latest.current.loadAlert(params.event) : latest.current.loadAlerts())
      .then(value => { if (ticket !== sequence.current) return; if ('alert' in value) setDetail(value); else setPage(value); })
      .catch(e => { if (ticket === sequence.current) setError(e instanceof Error ? e.message : 'No se pudieron consultar los avisos.'); })
      .finally(() => { if (ticket === sequence.current) setLoading(false); });
    return () => { sequence.current++; };
  }, [enabled, app.apiUrl, revision, params.event]);

  async function open(id: string, mark = false) {
    const ticket = ++sequence.current;
    setLoading(true); setError(null);
    try { const value = await latest.current.loadAlert(id, mark); if (ticket === sequence.current) setDetail(value); }
    catch (e) { if (ticket === sequence.current) setError(e instanceof Error ? e.message : 'No se pudo consultar el detalle.'); }
    finally { if (ticket === sequence.current) setLoading(false); }
  }
  async function more() {
    if (!page?.next_cursor) return;
    const ticket = ++sequence.current;
    setLoading(true); setError(null);
    try {
      const next = await latest.current.loadAlerts(page.next_cursor);
      if (ticket === sequence.current) setPage({ ...next, alerts: [...page.alerts, ...next.alerts.filter(a => !page.alerts.some(old => old.id === a.id))] });
    } catch (e) { if (ticket === sequence.current) setError(e instanceof Error ? e.message : 'No se pudo cargar más historial.'); }
    finally { if (ticket === sequence.current) setLoading(false); }
  }
  const zoneName = (zone: string) => app.favorites.find(f => f.id === zone)?.label || 'Zona seguida';
  function message(alert: Alert, full = false) {
    const o = alert.original;
    const expired = Date.parse(o.valid_until) <= Date.now();
    return <Card key={alert.id}>
      <Label>{o.title}{o.provenance === 'system_estimate' ? ' · ' + hazardLabels[o.hazard] : ''}</Label>
      <Tag text={alert.status === 'withdrawn' ? 'PUBLICACIÓN RETIRADA' : expired || alert.status === 'expired' ? 'VENCIDO · CONSERVADO EN HISTORIAL' : alert.status === 'superseded' ? 'VERSIÓN ANTERIOR' : 'AVISO VIGENTE'} />
      {o.provenance === 'system_estimate' ? <Body>{alert.zones.map(zoneName).join(', ')} · {o.horizon_hours} h · nivel {levelLabels[o.level].toLowerCase()}</Body>
        : o.provenance === 'citizen_report_reviewed_by_staff' ? <><Body>{alert.zones.map(zoneName).join(', ')} · {effectLabels[o.effect]}</Body><Tag text="REPORTE CIUDADANO REVISADO POR COORDINACIÓN" /></> : null}
      <Body>{o.text}</Body>
      {o.provenance === 'system_estimate' ? <Body muted>Cálculo: {formatTime(o.reference_time)}{'\n'}Vigencia del dato: {formatTime(o.valid_until)}</Body>
        : o.provenance === 'citizen_report_reviewed_by_staff' ? <Body muted>Evidencia: {formatTime(o.evidence_at)}{'\n'}Revisión: {formatTime(o.reviewed_at)}{'\n'}Vigencia del aviso: {formatTime(o.valid_until)}</Body> : null}
      {full ? <Body muted>Versión {alert.version}. Lo comunicado se conserva aunque cambien las condiciones. Una apertura registrada no demuestra lectura.</Body>
        : <Button label="Ver aviso y condiciones actuales" variant="tertiary" onPress={() => open(alert.id)} />}
    </Card>;
  }
  const current = detail?.current || page?.current || [];
  return <Screen eyebrow="MIS AVISOS" title="Avisos de tus zonas."
    description="Estimaciones preventivas del Damas y reportes revisados de la provincia. No equivalen a avisos oficiales.">
    <Button label="Volver a Mis zonas" variant="tertiary" onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/favorites'); }} />
    <Body>Las notificaciones al teléfono todavía no están habilitadas. Aquí puedes consultar los avisos guardados.</Body>
    {!enabled ? <Empty title="Vincula tus zonas para consultar los avisos.">En Mis zonas puedes autorizar la vinculación o reintentar su sincronización. Los nombres personales permanecen en tu dispositivo.</Empty> : <>
      <FieldError message={error} />
      {error ? <Body muted>No se pudieron confirmar las condiciones actuales. Los datos mostrados antes del error pueden haber cambiado.</Body> : null}
      <Button label="Actualizar avisos" variant="secondary" disabled={loading} onPress={() => setRevision(v => v + 1)} />
      {loading ? <Loading label="Consultando tus avisos…" /> : null}
      {detail ? <>
        <Label>Lo que se comunicó</Label>
        {message(detail.alert, true)}
        {!detail.alert.opened_at ? <Button label="Registrar que abrí este aviso" disabled={loading}
          onPress={() => open(detail.alert.id, true)} /> : <Body>Apertura registrada. Esto no confirma lectura ni atención.</Body>}
        <Button label="Volver a la bandeja" variant="tertiary" onPress={() => { if (params.event) router.replace('/alerts'); else { setDetail(null); setRevision(v => v + 1); } }} />
        <Disclosure title="Historial de este episodio">
          <Body muted>Se muestran hasta 50 versiones autorizadas. El historial completo disponible se consulta en la bandeja.</Body>
          {detail.history.map(a => <Button key={a.id} label={'Versión ' + a.version + ' · ' + a.original.title}
            variant="tertiary" disabled={loading} onPress={() => open(a.id)} />)}
        </Disclosure>
      </> : page ? <>
        {!page.alerts.length ? <Empty title="Todavía no hay avisos guardados.">La ausencia de avisos no significa ausencia de peligro. Una zona vinculada recientemente muestra sus condiciones sin reenviar avisos antiguos.</Empty> : page.alerts.map(a => message(a))}
        {page.next_cursor ? <Button label="Ver más avisos" variant="tertiary" disabled={loading} onPress={more} /> : null}
      </> : null}
      {detail?.incident_current ? <Card><Label>Estado actual del incidente</Label><IncidentSummary incident={detail.incident_current} /></Card> : null}
      {(page || detail) && (!detail || detail.alert.original.provenance === 'system_estimate') ? <Disclosure title={error ? 'Última consulta guardada' : 'Condiciones actuales de mis zonas'}>
        <Body muted>Son independientes del aviso original. La estimación solo cubre la parte procesada del Damas, no toda la zona favorita.</Body>
        {current.map(s => {
          const fresh = !!s.valid_until && Date.parse(s.valid_until) > Date.now();
          return <View key={[s.zone, s.hazard, s.horizon_hours].join(':')} style={{ gap: 6, marginBottom: 12 }}>
            <Label>{zoneName(s.zone)} · {hazardLabels[s.hazard]} · {s.horizon_hours} h</Label>
            <Body>{fresh ? levelLabels[s.level] : 'Sin estimación vigente'} · {fresh ? s.estimated_cells : 0} celdas con estimación.</Body>
            <Body muted>{fresh ? s.unknown_cells : s.estimated_cells + s.unknown_cells} sin estimación vigente. Cobertura parcial.</Body>
            {s.reference_time ? <Body muted>Cálculo: {formatTime(s.reference_time)}. Vigencia: {s.valid_until ? formatTime(s.valid_until) : 'sin estimación'}.</Body> : null}
          </View>;
        })}
      </Disclosure> : null}
    </>}
  </Screen>;
}
