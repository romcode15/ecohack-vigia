import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  announceImportant, Body, Button, Card, FieldError, Label, ScreenFootnote,
  ScreenFrame, ScreenHeader, Segmented, StepHeading, SwitchRow, Tag, s, useReducedMotion,
} from '../../components/ui';
import { proposeReportZone } from '../../domain/report-location';
import { loadReports, sendReport } from '../../services/risk-repository';
import { prepareReport } from '../../domain/report-submission.ts';
import type { PendingReport } from '../../domain/report-submission.ts';
import { reportColors, reportLabels, zoneAt, zoneFromMessage } from '../../domain/reports.ts';
import type { CitizenReport, ReportCategory, ReportMode, ReportPage, ReportTerritory, ReportZone } from '../../domain/reports.ts';
import { reportingTerritory } from '../../generated/report-territory';
import { formatTime } from '../../domain/risk.ts';
import { useVigia } from '../../state/AppProvider';
import { useInternalNotices } from '../../state/InternalNoticesProvider';
import { useForegroundRefresh } from '../../state/useForegroundRefresh';
import { colors, fs, reportPalettes, themed } from '../../theme';
import { useAppearance } from '../../state/AppearanceProvider';
import ReportMap from './ReportMap';
import { IncidentSummary } from '../../components/IncidentSummary';

const territory = reportingTerritory as ReportTerritory;
const zoneById = new Map<string, ReportZone>(territory.features.map(z => [z.id, z]));
const zoneNumber = new Map(territory.features.map((z, index) => [z.id, index + 1]));
const MAX_ACCESSIBLE_ZONES = 25;
const zoneLabel = (id: string) => `Zona provincial ${zoneNumber.get(id) ?? 'sin referencia'}`;

type SendState = { status: 'idle' | 'sending' } | { status: 'sent'; id: string; mode: ReportMode; zone: string; publication?: string }
  | { status: 'error'; error: string };
type Listing = { key: string; page: ReportPage | null; loading: boolean; error: string | null };

const ReportCardItem = memo(function ReportCardItem({ report }: { report: CitizenReport }) {
  useAppearance();
  const location = zoneLabel(report.cell_id);
  const modeLabel = report.data_mode === 'demonstration' ? 'DEMOSTRACIÓN' : 'REAL';
  const reported = formatTime(report.reported_at);
  const received = formatTime(report.received_at);
  return <Card style={{ marginBottom: 12 }}>
    <View accessible accessibilityLabel={`${reportLabels[report.hazard]}, modo ${modeLabel.toLowerCase()}, ${location}, sin verificación del hecho, reportado ${reported}, recibido ${received}`}
      style={{ gap: 8 }}>
      <Tag text={reportLabels[report.hazard] + ' · ' + modeLabel} color={reportColors[report.hazard]} />
      <Body>{location} · {report.publication_status === 'approved' ? 'Contenido aprobado para publicar' : 'Demostración sin revisión'}</Body>
      <Body muted>El hecho no ha sido verificado. {report.moderation_source === 'gemini' ? 'Moderación automática de texto.' : report.moderation_source === 'staff' ? 'Contenido revisado por el equipo.' : ''}</Body>
      {!report.incident ? <Body muted>Sin evidencia revisada ni atención registrada.</Body> : null}
      <Body muted>Reportado: {reported}{'\n'}Recibido: {received}</Body>
    </View>
    {report.incident ? <IncidentSummary incident={report.incident} /> : null}
  </Card>;
});

export default function ReportScreen() {
  useAppearance();
  const internalNotices = useInternalNotices();
  const app = useVigia();
  const reducedMotion = useReducedMotion();
  // The map's automatic demo fallback must never redirect report submissions.
  const server = app.dataMode === 'api' && !app.configurationError && app.apiUrl ? app.apiUrl : null;
  const [mode, setMode] = useState<ReportMode>('real');
  const [view, setView] = useState<'map' | 'new'>('map');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState<ReportCategory>('flood');
  const [filter, setFilter] = useState<ReportCategory | 'all'>('all');
  const [description, setDescription] = useState('');
  const [zone, setZone] = useState<ReportZone | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [proposed, setProposed] = useState<{ zone: ReportZone; accuracy: number | null } | null>(null);
  const locationRequest = useRef(0);
  useEffect(() => () => { locationRequest.current += 1; }, []);
  useFocusEffect(useCallback(() => () => {
    locationRequest.current += 1;
    setLocating(false);
    setProposed(null);
  }, []));
  const [coordinates, setCoordinates] = useState(false);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [showMap, setShowMap] = useState(true);
  const [mapEpoch, setMapEpoch] = useState(0);
  const [tileError, setTileError] = useState(false);
  const [showZoneList, setShowZoneList] = useState(false);
  const [zoneQuery, setZoneQuery] = useState('');
  const [zonePage, setZonePage] = useState(0);
  const [onlyZonesWithReports, setOnlyZonesWithReports] = useState(false);
  const [send, setSend] = useState<SendState>({ status: 'idle' });
  const [queryState, setQueryState] = useState<{ cursor?: string; revision: number }>({ revision: 0 });
  const key = JSON.stringify([server, mode, filter]);
  const [listing, setListing] = useState<Listing>({ key: '', page: null, loading: false, error: null });
  const state = listing.key === key ? listing : { key, page: null, loading: true, error: null };
  const sendController = useRef<AbortController | null>(null);
  const sendingSequence = useRef(0);
  const pendingReport = useRef<PendingReport | null>(null);
  const lastKey = useRef(key);
  const manualRefresh = useRef(false);
  useEffect(() => {
    sendingSequence.current += 1;
    sendController.current?.abort();
    sendController.current = null;
    pendingReport.current = null;
    setSend({ status: 'idle' });
  }, [server, mode]);
  useEffect(() => { pendingReport.current = null; }, [category, description, zone?.id]);

  /** Sale del formulario (cancelar o terminar) y deja todo listo para un reporte nuevo. */
  function finishReport(next: 'map' | 'new') {
    locationRequest.current += 1;
    setLocating(false);
    setProposed(null);
    setLocationError(null);
    setDescription('');
    setSend({ status: 'idle' });
    setStep(1);
    if (next === 'new') { setZone(null); setCategory('flood'); }
    setView(next);
    announceImportant(next === 'map' ? 'Mostrando reportes de la comunidad.' : 'Nuevo reporte. Paso 1 de 3.');
  }

  function moveStep(next: 1 | 2 | 3) {
    locationRequest.current += 1;
    setLocating(false);
    setProposed(null);
    setStep(next);
  }

  const effectiveCursor = lastKey.current === key ? queryState.cursor : undefined;
  useEffect(() => {
    if (lastKey.current !== key) {
      lastKey.current = key;
      if (queryState.cursor !== undefined) {
        setQueryState(prev => ({ ...prev, cursor: undefined }));
        return;
      }
    }
    if (!server) return;
    let active = true;
    const controller = new AbortController();
    const announce = manualRefresh.current;
    manualRefresh.current = false;
    setListing(previous => ({ key, page: previous.key === key ? previous.page : null, loading: true, error: null }));
    loadReports(server, mode, territory, controller.signal, {
      hazard: filter === 'all' ? undefined : filter, cursor: effectiveCursor,
    }).then(page => {
      if (!active) return;
      setListing(previous => {
        const merged = effectiveCursor && previous.key === key && previous.page
          ? [...previous.page.reports, ...page.reports] : page.reports;
        const deduped = Array.from(new Map(merged.map(report => [report.report_id, report])).values());
        if (announce) announceImportant(`Listado actualizado: ${deduped.length} reportes cargados.`);
        return { key, loading: false, error: null, page: { ...page, reports: deduped } };
      });
    }).catch(error => {
      if (!active) return;
      const msg = error instanceof Error ? error.message : 'No se pudieron consultar los reportes.';
      setListing(previous => ({ ...previous, key, loading: false, error: msg }));
      if (announce) announceImportant('Error al consultar reportes: ' + msg);
    });
    return () => { active = false; controller.abort(); };
  }, [key, server, mode, filter, effectiveCursor, queryState.revision, queryState.cursor]);

  const refresh = useCallback((announce = false) => {
    manualRefresh.current = announce;
    setQueryState(prev => ({ cursor: undefined, revision: prev.revision + 1 }));
  }, []);

  useForegroundRefresh(() => { if (!state.loading) refresh(false); }, !!server);
  useEffect(() => () => { sendingSequence.current += 1; sendController.current?.abort(); }, []);

  const choose = useCallback((selected: ReportZone | null, announce = true) => {
    locationRequest.current += 1;
    setLocating(false);
    setProposed(null);
    setZone(selected);
    if (selected) {
      setLocationError(null);
      if (announce) announceImportant(`Seleccionada ${zoneLabel(selected.id)}.`);
    } else {
      const msg = 'Elige un punto dentro del límite provincial. Fuera de él no se reciben reportes.';
      setLocationError(msg);
      if (announce) announceImportant('Error de ubicación: ' + msg);
    }
  }, []);

  const handleMapMessage = useCallback((value: unknown) => {
    choose(zoneFromMessage(value, territory), true);
  }, [choose]);

  async function useLocation() {
    const current = ++locationRequest.current;
    setLocating(true);
    setProposed(null);
    setLocationError(null);
    try {
      const proposal = await proposeReportZone(territory, {
        permission: async () => (await Location.requestForegroundPermissionsAsync()).granted,
        position: async () => {
          if (current !== locationRequest.current) throw new Error('Solicitud de ubicación cancelada.');
          const result = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          return result.coords;
        },
      });
      if (current !== locationRequest.current) return;
      setProposed(proposal);
      announceImportant('Ubicación propuesta. Confirma si el incidente ocurrió allí antes de enviar.');
    } catch (error) {
      if (current === locationRequest.current) setLocationError(error instanceof Error ? error.message : 'No se pudo obtener la ubicación. Elige el lugar manualmente.');
    } finally { if (current === locationRequest.current) setLocating(false); }
  }

  async function submit() {
    if (!server || !zone || !description.trim() || proposed || locating || sendController.current || send.status === 'sending') return;
    const sequence = ++sendingSequence.current;
    const controller = new AbortController();
    sendController.current = controller;
    const timeout = setTimeout(() => controller.abort(), 20_000);
    setSend({ status: 'sending' });
    try {
      pendingReport.current = prepareReport(pendingReport.current, server, {
        hazard: category, description: description.trim(),
        cell_id: zone.id, data_mode: mode,
      });
      const authorization = mode === 'real' ? await internalNotices.authorization(controller.signal) : undefined;
      const result = await sendReport(server, pendingReport.current.body, controller.signal, authorization);
      if (sequence !== sendingSequence.current) return;
      pendingReport.current = null;
      setSend({ status: 'sent', id: result.report_id, mode: result.data_mode, zone: zone.id, publication: result.publication_status });
      setDescription('');
      if (result.receipt_tracking) internalNotices.reportSent();
      announceImportant(`${result.data_mode === 'demonstration' ? 'Demostración recibida' : 'Reporte recibido para moderación'}. Zona ${zone.properties.label}.`);
      refresh(false);
    } catch (error) {
      if (sequence !== sendingSequence.current) return;
      const msg = error instanceof Error ? error.message : 'No se pudo enviar.';
      setSend({ status: 'error', error: msg });
      announceImportant('Error al enviar el reporte: ' + msg);
    } finally { clearTimeout(timeout); if (sequence === sendingSequence.current) sendController.current = null; }
  }

  const reports = useMemo(() => state.page?.reports || [], [state.page]);
  const visibleReports = useMemo(
    () => (zone ? reports.filter(report => report.cell_id === zone.id) : reports),
    [reports, zone],
  );
  const reportCountsByZone = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reports) counts.set(r.cell_id, (counts.get(r.cell_id) || 0) + 1);
    return counts;
  }, [reports]);

  const matchingZones = useMemo(() => {
    const q = zoneQuery.trim().toLowerCase();
    const list: ReportZone[] = [];
    for (const candidate of territory.features) {
      if (onlyZonesWithReports && !reportCountsByZone.has(candidate.id)) continue;
      if (q && !zoneLabel(candidate.id).toLowerCase().includes(q)
        && !candidate.properties.label.toLowerCase().includes(q) && !candidate.id.toLowerCase().includes(q)) continue;
      list.push(candidate);
    }
    return list;
  }, [zoneQuery, onlyZonesWithReports, reportCountsByZone]);
  const zonePages = Math.max(1, Math.ceil(matchingZones.length / MAX_ACCESSIBLE_ZONES));
  const currentZonePage = Math.min(zonePage, zonePages - 1);

  const missingForSubmit = proposed || locating ? 'Confirma la ubicación propuesta o elige el lugar manualmente.' : !server
    ? 'El servicio no está disponible para enviar. Revisa la conexión.'
    : !zone
      ? 'Selecciona una zona dentro de la provincia.'
      : !description.trim()
        ? 'Escribe qué viste para poder enviar el reporte.'
        : null;

  const renderItem = useCallback(
    ({ item }: { item: CitizenReport }) => <ReportCardItem report={item} />,
    [],
  );

  const mapCard = <Card style={{ padding: 12 }}>
      {view === 'new' ? <Label>O toca el lugar en el mapa</Label> : null}
      <View style={s.row}>
        <Button
          label={showZoneList ? 'Ocultar selector accesible de zonas' : 'Elegir zona en lista accesible'}
          variant="secondary" tone="utility" expanded={showZoneList}
          hint="Permite elegir cualquiera de las 732 zonas provinciales sin tocar el mapa"
          onPress={() => setShowZoneList(v => !v)}
        />
        <Button
          label={showMap ? 'Ocultar mapa interactivo' : 'Mostrar mapa interactivo'}
          variant="secondary" tone="utility" expanded={showMap}
          hint="Evita quedar dentro del visor cartográfico al navegar con lector de pantalla"
          onPress={() => setShowMap(v => !v)}
        />
      </View>
      {showMap ? <>
        <ReportMap
          key={mapEpoch}
          territory={territory}
          // Durante un reporte nuevo no se dibujan los reportes existentes: confundían con la ubicación propia.
          reports={view === 'new' ? noReports : reports}
          selectedId={proposed?.zone.id || zone?.id || null}
          onMessage={handleMapMessage}
          showTiles
          onTileStatus={setTileError}
          reducedMotion={reducedMotion}
        />
        {tileError ? <><Body muted>No se pudo cargar el fondo del mapa. Las zonas y los reportes siguen disponibles.</Body>
          <Button label="Reintentar fondo del mapa" variant="tertiary" tone="utility"
            onPress={() => { setTileError(false); setMapEpoch(value => value + 1); }} /></> : null}
        {/* La atribución del límite provincial solo hace falta cuando el mapa está a la vista. */}
        <Text style={[s.footnote, { textAlign: 'left', paddingTop: 0 }]}>
          {territory.metadata.source.attribution} · {territory.metadata.source.notice}
        </Text>
      </> : <Body muted>Mapa interactivo oculto. Usa el selector accesible de zonas, la zona del mapa preventivo o coordenadas.</Body>}
      {view === 'new' ? null : <>
        <Body muted>Toca una zona o usa la lista accesible. Los puntos de colores son reportes ya enviados, según su categoría; no son niveles preventivos ni incidentes confirmados. Varios reportes de una zona pueden superponerse.</Body>
        <View style={s.row}>
          {Object.entries(reportLabels).map(([id, label]) => <Tag key={id} text={'● ' + label} color={reportColors[id as ReportCategory]} />)}
        </View>
      </>}
    </Card>;

  const locationCard = <Card>
      <Label>{view === 'new' ? 'Lugar del incidente' : 'Zona aproximada seleccionada'}</Label>
      <Button label={locating ? 'Buscando ubicación…' : 'Usar mi ubicación actual'} variant={view === 'new' ? 'primary' : 'secondary'} disabled={locating} onPress={useLocation}
        hint="Solicita permiso de ubicación en primer plano y propone una zona para confirmar. Puedes elegir manualmente." />
      <Body muted>{view === 'new'
        ? 'Solo enviamos la zona aproximada, nunca tu ubicación exacta. Si pasó en otro lugar, tócalo en el mapa.'
        : 'Tu ubicación puede ser distinta del lugar del incidente. Solo se envía la zona aproximada, sin coordenadas exactas.'}</Body>
      {proposed ? <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
        <View style={rs.locationBox}>
          <Text style={rs.locationTitle}>Tu ubicación aproximada</Text>
          <Text style={rs.locationZone}>{zoneLabel(proposed.zone.id)}</Text>
          <Body muted>Está resaltada en el mapa de arriba.</Body>
        </View>
        <Label>¿El incidente ocurrió aquí?</Label>
        {proposed.accuracy !== null ? <Body muted>Precisión indicada por el teléfono: aproximadamente {Math.round(proposed.accuracy)} m. Revisa la zona.</Body> : null}
        <Button label="Confirmar esta zona" onPress={() => { choose(proposed.zone, true); setProposed(null); }} />
        <Button label="Elegir otro lugar" variant="tertiary" onPress={() => { setProposed(null); setShowMap(true); announceImportant('Elige el lugar del incidente en el mapa o la lista.'); }} />
      </View> : null}
      <View accessibilityLiveRegion="polite">
        {zone && !proposed ? <View style={rs.locationBox}>
          <Text style={rs.locationTitle}>Lugar elegido</Text>
          <Text style={rs.locationZone}>{zoneLabel(zone.id)}</Text>
          <Body muted>Zona aproximada, resaltada en el mapa.</Body>
        </View> : !proposed ? <Body>Todavía no elegiste un lugar. Toca el mapa, usa tu ubicación o elige en la lista.</Body> : null}
      </View>
      <FieldError message={locationError} />
      {app.selected?.properties.subscription_cell ? <Button label="Usar zona del mapa preventivo" variant="secondary"
        onPress={() => choose(zoneById.get(app.selected?.properties.subscription_cell || '') || null, true)} /> : null}
      {showZoneList ? <View style={{ gap: 10, paddingTop: 4 }}>
        <Label>Buscar zona provincial (732 disponibles; muestra hasta {MAX_ACCESSIBLE_ZONES})</Label>
        <TextInput
          style={s.input}
          accessibilityLabel="Buscar zona provincial por número o referencia"
          placeholder="Ej. Zona provincial 20"
          placeholderTextColor={colors.muted}
          value={zoneQuery}
          onChangeText={value => { setZoneQuery(value); setZonePage(0); }}
        />
        <SwitchRow
          label={`Solo zonas con reportes cargados (${reportCountsByZone.size})`}
          value={onlyZonesWithReports}
          onValueChange={setOnlyZonesWithReports}
        />
        {matchingZones.length === 0 ? <Body muted>No hay zonas que coincidan con ese filtro.</Body> : null}
        <View style={{ gap: 8 }}>
          {matchingZones.slice(currentZonePage * MAX_ACCESSIBLE_ZONES, (currentZonePage + 1) * MAX_ACCESSIBLE_ZONES).map(candidate => {
            const isSelected = zone?.id === candidate.id;
            const count = reportCountsByZone.get(candidate.id) || 0;
            return <Pressable
              key={candidate.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${zoneLabel(candidate.id)}${count ? `, ${count} reportes` : ''}`}
              onPress={() => choose(candidate, true)}
              style={({ pressed }) => [{
                minHeight: 48, padding: 12, borderRadius: 12,
                borderWidth: isSelected ? 2 : 1,
                borderColor: isSelected ? colors.brand : colors.line,
                backgroundColor: isSelected ? colors.soft : colors.paper,
                gap: 4, opacity: pressed ? 0.8 : 1,
              }]}>
              <Text style={{ color: colors.ink, fontSize: fs(14), fontWeight: '700' }}>{zoneLabel(candidate.id)}</Text>
              {count ? <Body muted>{count} reporte(s) cargados</Body> : null}
              {app.channel === 'interno' ? <Body muted>Referencia H3 {candidate.id}</Body> : null}
            </Pressable>;
          })}
        </View>
        <Body muted>Página {currentZonePage + 1} de {zonePages}. Los números identifican zonas aproximadas, no nombres de barrios.</Body>
        <Button label="Zonas anteriores" variant="tertiary" disabled={currentZonePage === 0} onPress={() => setZonePage(currentZonePage - 1)} />
        <Button label="Más zonas" variant="tertiary" disabled={currentZonePage + 1 >= zonePages} onPress={() => setZonePage(currentZonePage + 1)} />
      </View> : null}
      {app.channel === 'interno' ? <Button label={coordinates ? 'Ocultar entrada por coordenadas' : 'Elegir zona por coordenadas'} variant="secondary" tone="utility" expanded={coordinates} onPress={() => setCoordinates(value => !value)} /> : null}
      {coordinates && app.channel === 'interno' ? <>
        <Label>Latitud</Label>
        <TextInput accessibilityLabel="Latitud para elegir zona" style={s.input} value={latitude} onChangeText={setLatitude}
          placeholder="Latitud, por ejemplo -0.25" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" />
        <Label>Longitud</Label>
        <TextInput accessibilityLabel="Longitud para elegir zona" style={s.input} value={longitude} onChangeText={setLongitude}
          placeholder="Longitud, por ejemplo -79.17" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" />
        <Button label="Seleccionar zona" variant="secondary" onPress={() => choose(latitude.trim() && longitude.trim()
          ? zoneAt(territory, Number(longitude.replace(',', '.')), Number(latitude.replace(',', '.'))) : null, true)} />
        <Body muted>Las coordenadas solo se usan aquí para elegir una zona. Se envía el identificador de la zona aproximada.</Body>
      </> : null}
    </Card>;

  const cancelButton = <Button label="Cancelar reporte" variant="secondary" disabled={send.status === 'sending'}
    hint="Descarta este reporte y vuelve a la lista de reportes" onPress={() => finishReport('map')} />;

  const listHeader = <View style={{ gap: 16, marginBottom: view === 'map' && visibleReports.length ? 12 : 0 }}>
    <ScreenHeader
      eyebrow="GESTIÓN · PROVINCIA"
      title="Reportes de la comunidad."
      description="Ubica y consulta hechos reportados en Santo Domingo de los Tsáchilas. No modifican el índice preventivo."
    />
    <Button label="Mis reportes y resultados" variant="secondary" onPress={() => router.navigate('/my-reports')} />
    {view === 'new' ? null : <Card>
      {app.channel === 'interno' ? <>
      <Label>Modo de reportes</Label>
      <Segmented<ReportMode> label="Modo de reportes" value={mode}
        disabled={send.status === 'sending'} onChange={value => {
          setMode(value);
          announceImportant(value === 'demonstration' ? 'Modo Demostración seleccionado.' : 'Modo Reportes reales seleccionado.');
        }}
        options={[
          { value: 'demonstration', label: 'Demostración' }, { value: 'real', label: 'Reportes reales' },
        ]} />
      <Body muted>{mode === 'demonstration' ? 'Las pruebas se guardan y consultan separadas de los reportes reales.'
        : 'Solo publicaciones aprobadas. La moderación revisa el contenido; no confirma que el incidente ocurrió.'}</Body>
      </> : <Body muted>Solo contenido aprobado para publicar. La moderación no confirma que el incidente ocurrió.</Body>}
      <Label>Acción de reportes</Label>
      <Segmented<'map' | 'new'> label="Acción de reportes" value={view}
        disabled={send.status === 'sending'} onChange={value => {
          locationRequest.current += 1; setLocating(false); setProposed(null);
          setView(value);
          announceImportant(value === 'map' ? 'Mostrando consulta de reportes.' : 'Mostrando formulario de nuevo reporte.');
        }}
        options={[
          { value: 'map', label: 'Ver reportes' }, { value: 'new', label: 'Nuevo reporte' },
        ]} />
      {!server ? <Body>El servicio no está disponible. Puedes elegir una zona sin conexión; el envío requiere conexión al servidor.</Body> : null}
      <Body muted>{state.page?.coordination
        ? state.page.coordination.active && !!state.page.coordination.active_until && Date.parse(state.page.coordination.active_until) > Date.now()
          ? 'Revisión de reportes: coordinación activa hasta ' + formatTime(state.page.coordination.active_until) + '.'
          : 'Revisión de reportes: sin coordinación en este momento.'
        : 'Disponibilidad de revisión: sin información reciente.'} La prevención continúa de forma independiente.</Body>
    </Card>}
    {view === 'new' && send.status !== 'sent' ? <View style={{ gap: 10 }}>
      <StepHeading>{`Paso ${step} de 3 · ${step === 1 ? '¿Qué pasó?' : step === 2 ? '¿Dónde pasó?' : 'Cuéntanos y envía'}`}</StepHeading>
      <View style={{ flexDirection: 'row', gap: 6 }} accessible={false} importantForAccessibility="no">
        {[1, 2, 3].map(n => <View key={n} style={[rs.progress, n <= step && rs.progressDone]} />)}
      </View>
    </View> : null}
    {view === 'new' && step === 1 ? <Card>
      <Body>Elige lo que viste:</Body>
      <View accessibilityRole="radiogroup" accessibilityLabel="Situación observada" style={{ gap: 10 }}>
        {categoryOptions.map(option => {
          const checked = category === option.value;
          return <Pressable key={option.value} accessibilityRole="radio" accessibilityLabel={reportLabels[option.value]}
            accessibilityHint={option.text} accessibilityState={{ checked }} aria-checked={checked}
            onPress={() => { setCategory(option.value); announceImportant(reportLabels[option.value] + ' seleccionado.'); }}
            style={({ pressed }) => [rs.option, checked && rs.optionChecked, pressed && { opacity: 0.85 }]}>
            <View style={[rs.optionIcon, { backgroundColor: reportPalettes.light[option.value] }]}>
              <Text accessible={false} importantForAccessibility="no" style={rs.optionGlyph}>{option.icon}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={rs.optionTitle}>{reportLabels[option.value]}</Text>
              <Text style={rs.optionText}>{option.text}</Text>
            </View>
            <View style={[rs.radio, checked && rs.radioChecked]}>{checked ? <View style={rs.radioDot} /> : null}</View>
          </Pressable>;
        })}
      </View>
      <Body muted>Si hay personas en peligro, llama primero al ECU 911.</Body>
      <Button label="Continuar con ubicación" onPress={() => moveStep(2)} />
      {cancelButton}
    </Card> : null}
    {view === 'map' || step === 2
      ? view === 'new' ? <>{locationCard}{mapCard}</> : <>{mapCard}{locationCard}</>
      : null}
    {view === 'new' && step === 2 ? <Card>
      <Button label="Continuar con descripción" variant={proposed ? 'secondary' : 'primary'} disabled={!zone || locating || !!proposed} onPress={() => moveStep(3)} />
      <Button label="Volver a situación" variant="tertiary" onPress={() => moveStep(1)} />
      {cancelButton}
    </Card> : null}
    {view === 'new' && send.status === 'sent' ? <Card>
      <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
        <Tag text={send.mode === 'demonstration' ? 'DEMOSTRACIÓN RECIBIDA' : 'REPORTE REAL RECIBIDO'} />
        <Text accessibilityRole="header" style={rs.sentTitle}>¡Gracias! Recibimos tu reporte.</Text>
        <Body>{send.mode === 'demonstration' ? 'Prueba guardada por separado.'
          : send.publication === 'approved' ? 'Contenido aprobado para publicar; el hecho sigue sin verificar.'
            : send.publication === 'rejected' || send.publication === 'withdrawn' ? 'Recibido. Su publicación no está habilitada.'
              : 'Recibido para moderación. Aún no aparece públicamente.'} {zoneLabel(send.zone)}.</Body>
        <Body muted>Código de recepción: {send.id}</Body>
        <Body muted>Si hay personas en peligro, llama al ECU 911.</Body>
        <Button label="Hacer otro reporte" onPress={() => finishReport('new')} />
        <Button label="Ver reportes" variant="secondary" onPress={() => finishReport('map')} />
      </View>
    </Card> : view === 'new' && step === 3 ? <Card>
      {mode === 'demonstration' ? <Tag text="NUEVO REPORTE DE DEMOSTRACIÓN" /> : null}
      <View style={rs.summary}>
        <View style={rs.summaryRow}>
          <View style={{ flex: 1 }}><Text style={rs.summaryLabel}>Qué pasó</Text><Text style={rs.summaryValue}>{reportLabels[category]}</Text></View>
          <Button label="Cambiar qué pasó" variant="tertiary" disabled={send.status === 'sending'} onPress={() => moveStep(1)} />
        </View>
        <View style={rs.summaryRow}>
          <View style={{ flex: 1 }}><Text style={rs.summaryLabel}>Dónde</Text><Text style={rs.summaryValue}>{zone ? zoneLabel(zone.id) : 'Sin lugar elegido'}</Text></View>
          <Button label="Cambiar lugar" variant="tertiary" disabled={send.status === 'sending'} onPress={() => moveStep(2)} />
        </View>
      </View>
      <Label>Cuéntanos qué viste</Label>
      <TextInput style={[s.input, { minHeight: 110, textAlignVertical: 'top' }]} multiline maxLength={500}
        accessibilityLabel="Descripción sin datos personales"
        accessibilityHint="Hasta 500 caracteres. No incluyas nombres, teléfonos ni direcciones exactas."
        placeholder="Ej.: El agua cubre la vía frente a la escuela y no pasan los carros."
        placeholderTextColor={colors.muted}
        editable={send.status !== 'sending'} value={description} onChangeText={value => { setDescription(value); setSend({ status: 'idle' }); }} />
      <Body muted>{description.length}/500 · No escribas nombres ni teléfonos: lo que escribas solo lo lee el equipo que revisa los reportes.</Body>
      {mode === 'real' ? <Body muted>Podrás ver cómo va tu reporte en Mis reportes.</Body> : null}
      {missingForSubmit ? <Body muted>{missingForSubmit}</Body> : null}
      <Button label={send.status === 'sending' ? 'Enviando…' : mode === 'demonstration' ? 'Enviar demostración' : 'Enviar reporte'}
        disabled={Boolean(missingForSubmit) || send.status === 'sending'} onPress={submit} />
      {send.status === 'error' ? <FieldError message={send.error} /> : null}
      <Button label="Volver a ubicación" variant="tertiary" disabled={send.status === 'sending'} onPress={() => moveStep(2)} />
      {cancelButton}
    </Card> : view === 'map' ? <Card>
      <Label>Filtrar por categoría</Label>
      <Segmented<ReportCategory | 'all'> label="Filtrar reportes" value={filter} onChange={value => {
        setFilter(value);
        announceImportant(value === 'all' ? 'Mostrando todas las categorías.' : 'Filtrado por ' + reportLabels[value] + '.');
      }}
        options={[{ value: 'all', label: 'Todos' }, ...Object.entries(reportLabels).map(([value, label]) => ({ value: value as ReportCategory, label }))]} />
      {state.loading && server ? <View accessibilityLiveRegion="polite"><ActivityIndicator color={colors.ink} accessibilityLabel="Cargando reportes" /></View> : null}
      <FieldError message={state.error ? `${state.error} Los datos anteriores, si aparecen, conservan su fecha.` : null} />
      {server && !state.loading && !state.error && visibleReports.length === 0 ? <Body>No hay publicaciones para este modo, categoría y zona. Eso no indica ausencia de incidentes.</Body> : null}
      {state.page ? <Body muted>{visibleReports.length} de {reports.length} reportes mostrados. Consultado: {formatTime(state.page.generated_at)}. Contenido moderado no equivale a hecho verificado.</Body> : null}
      <Button label="Actualizar reportes" variant="secondary" disabled={!server || state.loading} onPress={() => refresh(true)} />
    </Card> : null}
  </View>;

  const listFooter = <View style={{ gap: 12, marginTop: 4 }}>
    {view === 'map' && state.page?.next_cursor ? <Button label="Cargar más reportes" variant="secondary" disabled={state.loading}
      onPress={() => setQueryState(prev => ({ ...prev, cursor: state.page?.next_cursor || undefined }))} /> : null}
    {view === 'map' && zone ? <Button label="Mostrar listado de toda la provincia" variant="tertiary"
      onPress={() => { setZone(null); announceImportant('Mostrando reportes de toda la provincia.'); }} /> : null}
    <Body muted>Vigía no atiende emergencias. Si hay personas en peligro inmediato, comunícate con el ECU 911.</Body>
    <ScreenFootnote />
  </View>;

  return <ScreenFrame sourceLabel={mode === 'demonstration' ? 'REPORTES · DEMOSTRACIÓN' : 'REPORTES · MODERACIÓN DE CONTENIDO'}>
    <FlatList
      data={view === 'map' ? visibleReports : []}
      keyExtractor={item => item.report_id}
      renderItem={renderItem}
      ListHeaderComponent={listHeader}
      ListFooterComponent={listFooter}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={12}
      maxToRenderPerBatch={12}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
    />
  </ScreenFrame>;
}

const noReports: CitizenReport[] = [];

/** Las tres situaciones que se pueden reportar, con un ícono y una frase que ayuda a elegir. */
const categoryOptions: { value: ReportCategory; icon: string; text: string }[] = [
  { value: 'flood', icon: '≈', text: 'Agua acumulada, río o quebrada desbordada.' },
  { value: 'landslide', icon: '▲', text: 'Tierra, lodo o rocas que cayeron.' },
  { value: 'road', icon: '⌒', text: 'Camino cortado o puente dañado.' },
  { value: 'sinkhole', icon: '◎', text: 'Hueco o hundimiento en la vía o el suelo.' },
  { value: 'other', icon: '•••', text: 'Otra situación de riesgo que no está en la lista.' },
];

const rs = themed(() => StyleSheet.create({
  locationBox: {
    backgroundColor: colors.soft, borderRadius: 12, borderLeftWidth: 5, borderLeftColor: colors.brand,
    paddingVertical: 10, paddingHorizontal: 12, gap: 2,
  },
  locationTitle: { color: colors.brand, fontSize: fs(13), fontWeight: '800' },
  locationZone: { color: colors.ink, fontSize: fs(17), fontWeight: '800' },
  sentTitle: { color: colors.ink, fontSize: fs(20), lineHeight: fs(26), fontWeight: '800' },
  progress: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.line },
  progressDone: { backgroundColor: colors.brand },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 72,
    borderRadius: 14, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.paper,
  },
  optionChecked: { borderColor: colors.brand, borderWidth: 2, backgroundColor: colors.soft },
  optionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  optionGlyph: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  optionTitle: { color: colors.ink, fontSize: fs(16), fontWeight: '800' },
  optionText: { color: colors.muted, fontSize: fs(13), lineHeight: fs(18) },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioChecked: { borderColor: colors.brand },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.brand },
  summary: { backgroundColor: colors.soft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  summaryLabel: { color: colors.muted, fontSize: fs(12), fontWeight: '700' },
  summaryValue: { color: colors.ink, fontSize: fs(16), fontWeight: '800' },
}));
