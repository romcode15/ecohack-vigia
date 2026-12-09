import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, TextInput } from 'react-native';
import { Body, Button, Card, Label, Screen, Segmented, Tag, s } from '../../components/ui';
import { loadReports, sendReport } from '../../services/risk-repository';
import { reportColors, reportLabels, zoneAt, zoneFromMessage } from '../../domain/reports.ts';
import type { ReportCategory, ReportMode, ReportPage, ReportTerritory, ReportZone } from '../../domain/reports.ts';
import { reportingTerritory } from '../../generated/report-territory';
import { formatTime } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { useForegroundRefresh } from '../../state/useForegroundRefresh';
import ReportMap from './ReportMap';

const territory = reportingTerritory as ReportTerritory;
type SendState = { status: 'idle' | 'sending' } | { status: 'sent'; id: string; mode: ReportMode; zone: string }
  | { status: 'error'; error: string };
type Listing = { key: string; page: ReportPage | null; loading: boolean; error: string | null };

export default function ReportScreen() {
  const app = useVigia();
  // The map's automatic demo fallback must never redirect report submissions.
  const server = app.dataMode === 'api' ? app.apiUrl : null;
  const [mode, setMode] = useState<ReportMode>('demonstration');
  const [view, setView] = useState<'map' | 'new'>('map');
  const [category, setCategory] = useState<ReportCategory>('flood');
  const [filter, setFilter] = useState<ReportCategory | 'all'>('all');
  const [description, setDescription] = useState('');
  const [zone, setZone] = useState<ReportZone | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [coordinates, setCoordinates] = useState(false);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [send, setSend] = useState<SendState>({ status: 'idle' });
  const [revision, setRevision] = useState(0);
  const [cursor, setCursor] = useState<string | undefined>();
  const key = JSON.stringify([server, mode, filter]);
  const [listing, setListing] = useState<Listing>({ key: '', page: null, loading: false, error: null });
  const state = listing.key === key ? listing : { key, page: null, loading: true, error: null };
  const sendController = useRef<AbortController | null>(null);
  const refresh = () => { setCursor(undefined); setRevision(value => value + 1); };
  useForegroundRefresh(() => { if (!state.loading) refresh(); }, !!server);
  useEffect(() => () => sendController.current?.abort(), []);
  useEffect(() => { setCursor(undefined); }, [key]);
  useEffect(() => {
    if (!server) return;
    let active = true;
    const controller = new AbortController();
    const pageCursor = listing.key === key ? cursor : undefined;
    setListing(previous => ({ key, page: previous.key === key ? previous.page : null, loading: true, error: null }));
    loadReports(server, mode, territory, controller.signal, {
      hazard: filter === 'all' ? undefined : filter, cursor: pageCursor,
    }).then(page => {
      if (!active) return;
      setListing(previous => {
        const reports = pageCursor && previous.key === key && previous.page
          ? [...previous.page.reports, ...page.reports] : page.reports;
        return { key, loading: false, error: null, page: { ...page,
          reports: Array.from(new Map(reports.map(report => [report.report_id, report])).values()) } };
      });
    }).catch(error => {
      if (active) setListing(previous => ({ ...previous, key, loading: false,
        error: error instanceof Error ? error.message : 'No se pudieron consultar los reportes.' }));
    });
    return () => { active = false; controller.abort(); };
  }, [key, server, mode, filter, cursor, revision]);

  function choose(selected: ReportZone | null) {
    setZone(selected);
    setLocationError(selected ? null : 'Elige un punto dentro del límite provincial. Fuera de él no se reciben reportes.');
  }
  async function submit() {
    if (!server || !zone || !description.trim() || send.status === 'sending') return;
    const controller = new AbortController();
    sendController.current = controller;
    const timeout = setTimeout(() => controller.abort(), 12_000);
    setSend({ status: 'sending' });
    try {
      const result = await sendReport(server, { hazard: category, description: description.trim(),
        cell_id: zone.id, data_mode: mode, reported_at: new Date().toISOString() }, controller.signal);
      setSend({ status: 'sent', id: result.report_id, mode: result.data_mode, zone: zone.id });
      setDescription(''); refresh();
    } catch (error) {
      setSend({ status: 'error', error: error instanceof Error ? error.message : 'No se pudo enviar.' });
    } finally { clearTimeout(timeout); sendController.current = null; }
  }
  const reports = state.page?.reports || [];
  return <Screen eyebrow="GESTIÓN · PROVINCIA" title="Reportes de la comunidad."
    sourceLabel={mode === 'demonstration' ? 'REPORTES · DEMOSTRACIÓN' : 'REPORTES REALES · SIN REVISAR'}
    description="Ubica y consulta hechos reportados en Santo Domingo de los Tsáchilas. No modifican el índice preventivo.">
    <Card>
      <Segmented<ReportMode> label="Tipo de datos" value={mode} onChange={value => { setMode(value); setCursor(undefined); }} options={[
        { value: 'demonstration', label: 'Demostración' }, { value: 'real', label: 'Reportes reales' },
      ]} />
      <Body muted>{mode === 'demonstration' ? 'Las pruebas se guardan y consultan separadas de los reportes reales.'
        : 'Reportes recibidos sin revisión humana. No confirman un incidente ni indican seguridad.'}</Body>
      <Segmented<'map' | 'new'> label="Acción de reportes" value={view} onChange={setView} options={[
        { value: 'map', label: 'Ver reportes' }, { value: 'new', label: 'Nuevo reporte' },
      ]} />
      {!server ? <Body>Activa Servidor Vigía en Favoritas para enviar o consultar. Puedes explorar las zonas sin conexión.</Body>
        : <Body muted>Se usa el servidor configurado en Favoritas. El respaldo del mapa preventivo no cambia este destino.</Body>}
    </Card>
    <Card style={{ padding: 8 }}>
      <ReportMap territory={territory} reports={reports} selectedId={zone?.id || null}
        onMessage={value => choose(zoneFromMessage(value, territory))} />
      <Body muted>Toca una zona. Los símbolos identifican categorías, no niveles de riesgo. Varios reportes de una zona pueden superponerse.</Body>
      {Object.entries(reportLabels).map(([id, label]) => <Tag key={id} text={label} color={reportColors[id as ReportCategory]} />)}
      <Body muted>{territory.metadata.source.attribution}. {territory.metadata.source.notice}</Body>
    </Card>
    <Card>
      <Label>Zona aproximada seleccionada</Label><Body>{zone?.properties.label || 'Ninguna. Elige un lugar en el mapa.'}</Body>
      {locationError ? <Body>{locationError}</Body> : null}
      {app.selected?.properties.subscription_cell ? <Button label="Usar zona del mapa preventivo" secondary
        onPress={() => choose(territory.features.find(z => z.id === app.selected?.properties.subscription_cell) || null)} /> : null}
      <Button label={coordinates ? 'Ocultar entrada por coordenadas' : 'Elegir zona por coordenadas'} secondary onPress={() => setCoordinates(value => !value)} />
      {coordinates ? <>
        <TextInput accessibilityLabel="Latitud para elegir zona" style={s.input} value={latitude} onChangeText={setLatitude} placeholder="Latitud, por ejemplo -0.25" keyboardType="numbers-and-punctuation" />
        <TextInput accessibilityLabel="Longitud para elegir zona" style={s.input} value={longitude} onChangeText={setLongitude} placeholder="Longitud, por ejemplo -79.17" keyboardType="numbers-and-punctuation" />
        <Button label="Seleccionar zona" onPress={() => choose(latitude.trim() && longitude.trim()
          ? zoneAt(territory, Number(longitude.replace(',', '.')), Number(latitude.replace(',', '.'))) : null)} />
        <Body muted>Las coordenadas solo se usan aquí para elegir una zona. Se envía el identificador de la zona aproximada.</Body>
      </> : null}
    </Card>
    {view === 'new' ? <Card>
      <Tag text={mode === 'demonstration' ? 'NUEVO REPORTE DE DEMOSTRACIÓN' : 'NUEVO REPORTE REAL'} />
      <Segmented<ReportCategory> label="Situación observada" value={category} onChange={setCategory}
        options={Object.entries(reportLabels).map(([value, label]) => ({ value: value as ReportCategory, label }))} />
      <Label>Describe lo observado</Label>
      <TextInput style={[s.input, { minHeight: 110, textAlignVertical: 'top' }]} multiline maxLength={500}
        accessibilityLabel="Descripción sin datos personales" placeholder="Sin nombres, teléfonos, direcciones ni solicitudes de emergencia."
        value={description} onChangeText={setDescription} />
      <Body muted>La descripción se conserva para una futura revisión. El mapa público muestra solo categoría, zona, fechas y estado.</Body>
      <Button label={send.status === 'sending' ? 'Enviando…' : mode === 'demonstration' ? 'Enviar demostración' : 'Enviar reporte real'}
        disabled={!server || !zone || !description.trim() || send.status === 'sending'} onPress={submit} />
      {send.status === 'sent' ? <>
        <Tag text={send.mode === 'demonstration' ? 'DEMOSTRACIÓN RECIBIDA' : 'REPORTE REAL RECIBIDO'} />
        <Body>Pendiente de revisión humana. Código: {send.id}. Zona: {send.zone}.</Body>
      </> : send.status === 'error' ? <Body>{send.error}</Body> : null}
    </Card> : <Card>
      <Segmented<ReportCategory | 'all'> label="Filtrar reportes" value={filter} onChange={value => { setFilter(value); setCursor(undefined); }}
        options={[{ value: 'all', label: 'Todos' }, ...Object.entries(reportLabels).map(([value, label]) => ({ value: value as ReportCategory, label }))]} />
      {state.loading && server ? <ActivityIndicator /> : null}
      {state.error ? <Body>{state.error} Los datos anteriores, si aparecen, conservan su fecha.</Body> : null}
      {server && !state.loading && !state.error && reports.length === 0 ? <Body>No hay reportes recibidos para este modo y categoría.</Body> : null}
      {state.page ? <Body muted>{reports.length} reportes cargados. Consultado: {formatTime(state.page.generated_at)}. Revisión humana no disponible.</Body> : null}
      <Button label="Actualizar reportes" secondary disabled={!server || state.loading} onPress={refresh} />
      {state.page?.next_cursor ? <Button label="Cargar más reportes" disabled={state.loading}
        onPress={() => setCursor(state.page?.next_cursor || undefined)} /> : null}
      {reports.filter(report => !zone || report.cell_id === zone.id).map(report => <Card key={report.report_id}>
        <Tag text={reportLabels[report.hazard] + ' · ' + (report.data_mode === 'demonstration' ? 'DEMOSTRACIÓN' : 'REAL')}
          color={reportColors[report.hazard]} />
        <Body>Sin revisar · Zona {report.cell_id}</Body>
        <Body muted>Reportado: {formatTime(report.reported_at)}{'\n'}Recibido: {formatTime(report.received_at)}</Body>
      </Card>)}
      {zone ? <Button label="Mostrar listado de toda la provincia" secondary onPress={() => setZone(null)} /> : null}
    </Card>}
    <Body muted>Vigía no atiende emergencias. Si hay personas en peligro inmediato, comunícate con el ECU 911.</Body>
  </Screen>;
}
