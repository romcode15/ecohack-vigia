import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { ActivityIndicator, FlatList, Platform, Pressable, Text, TextInput, View } from 'react-native';
import {
  announceImportant, Body, Button, Card, FieldError, Label, ScreenFootnote,
  ScreenFrame, ScreenHeader, Segmented, SwitchRow, Tag, s, useReducedMotion,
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
import { useForegroundRefresh } from '../../state/useForegroundRefresh';
import { colors } from '../../theme';
import ReportMap from './ReportMap';

const territory = reportingTerritory as ReportTerritory;
const zoneById = new Map<string, ReportZone>(territory.features.map(z => [z.id, z]));
const MAX_ACCESSIBLE_ZONES = 25;

type SendState = { status: 'idle' | 'sending' } | { status: 'sent'; id: string; mode: ReportMode; zone: string; publication?: string }
  | { status: 'error'; error: string };
type Listing = { key: string; page: ReportPage | null; loading: boolean; error: string | null };

const ReportCardItem = memo(function ReportCardItem({ report }: { report: CitizenReport }) {
  const zoneLabel = zoneById.get(report.cell_id)?.properties.label || ('Zona ' + report.cell_id);
  const modeLabel = report.data_mode === 'demonstration' ? 'DEMOSTRACIÓN' : 'REAL';
  const reported = formatTime(report.reported_at);
  const received = formatTime(report.received_at);
  return <Card style={{ marginBottom: 12 }}>
    <View accessible accessibilityLabel={`${reportLabels[report.hazard]}, modo ${modeLabel.toLowerCase()}, ${zoneLabel}, sin verificación del hecho, reportado ${reported}, recibido ${received}`}
      style={{ gap: 8 }}>
      <Tag text={reportLabels[report.hazard] + ' · ' + modeLabel} color={reportColors[report.hazard]} />
      <Body>{zoneLabel} · {report.publication_status === 'approved' ? 'Contenido aprobado para publicar' : 'Demostración sin revisión'} (código H3 {report.cell_id})</Body>
      <Body muted>El hecho no ha sido verificado. {report.moderation_source === 'gemini' ? 'Moderación automática de texto.' : report.moderation_source === 'staff' ? 'Contenido revisado por el equipo.' : ''}</Body>
      <Body muted>Atención/coordinación: no registrada en el piloto.{'\n'}Reportado: {reported}{'\n'}Recibido: {received}</Body>
    </View>
  </Card>;
});

export default function ReportScreen() {
  const app = useVigia();
  const reducedMotion = useReducedMotion();
  // The map's automatic demo fallback must never redirect report submissions.
  const server = app.dataMode === 'api' ? app.apiUrl : null;
  const [mode, setMode] = useState<ReportMode>('demonstration');
  const [view, setView] = useState<'map' | 'new'>('map');
  const [category, setCategory] = useState<ReportCategory>('flood');
  const [filter, setFilter] = useState<ReportCategory | 'all'>('all');
  const [description, setDescription] = useState('');
  const [zone, setZone] = useState<ReportZone | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [proposed, setProposed] = useState<{ zone: ReportZone; accuracy: number | null } | null>(null);
  const locationRequest = useRef(0);
  useEffect(() => () => { locationRequest.current += 1; }, []);
  const [coordinates, setCoordinates] = useState(false);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [showMap, setShowMap] = useState(true);
  const [showTiles, setShowTiles] = useState(true);
  const [tileError, setTileError] = useState(false);
  const [showZoneList, setShowZoneList] = useState(false);
  const [zoneQuery, setZoneQuery] = useState('');
  const [onlyZonesWithReports, setOnlyZonesWithReports] = useState(false);
  const [send, setSend] = useState<SendState>({ status: 'idle' });
  const [queryState, setQueryState] = useState<{ cursor?: string; revision: number }>({ revision: 0 });
  const key = JSON.stringify([server, mode, filter]);
  const [listing, setListing] = useState<Listing>({ key: '', page: null, loading: false, error: null });
  const state = listing.key === key ? listing : { key, page: null, loading: true, error: null };
  const sendController = useRef<AbortController | null>(null);
  const pendingReport = useRef<PendingReport | null>(null);
  const lastKey = useRef(key);
  const manualRefresh = useRef(false);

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
  useEffect(() => () => sendController.current?.abort(), []);

  const choose = useCallback((selected: ReportZone | null, announce = true) => {
    locationRequest.current += 1;
    setLocating(false);
    setProposed(null);
    setZone(selected);
    if (selected) {
      setLocationError(null);
      if (announce) announceImportant(`Zona seleccionada: ${selected.properties.label}.`);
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
    if (!server || !zone || !description.trim() || proposed || locating || send.status === 'sending') return;
    const controller = new AbortController();
    sendController.current = controller;
    const timeout = setTimeout(() => controller.abort(), 12_000);
    setSend({ status: 'sending' });
    try {
      pendingReport.current = prepareReport(pendingReport.current, server, {
        hazard: category, description: description.trim(),
        cell_id: zone.id, data_mode: mode,
      });
      const result = await sendReport(server, pendingReport.current.body, controller.signal);
      pendingReport.current = null;
      setSend({ status: 'sent', id: result.report_id, mode: result.data_mode, zone: zone.id, publication: result.publication_status });
      setDescription('');
      announceImportant(`${result.data_mode === 'demonstration' ? 'Demostración recibida' : 'Reporte recibido para moderación'}. Zona ${zone.properties.label}.`);
      refresh(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'No se pudo enviar.';
      setSend({ status: 'error', error: msg });
      announceImportant('Error al enviar el reporte: ' + msg);
    } finally { clearTimeout(timeout); sendController.current = null; }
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
      if (q && !candidate.properties.label.toLowerCase().includes(q) && !candidate.id.toLowerCase().includes(q)) continue;
      list.push(candidate);
      if (list.length >= MAX_ACCESSIBLE_ZONES) break;
    }
    return list;
  }, [zoneQuery, onlyZonesWithReports, reportCountsByZone]);

  const missingForSubmit = proposed || locating ? 'Confirma la ubicación propuesta o elige el lugar manualmente.' : !server
    ? 'Activa Servidor Vigía en Favoritas para poder enviar.'
    : !zone
      ? 'Selecciona una zona dentro de la provincia.'
      : !description.trim()
        ? 'Escribe una breve descripción sin datos personales.'
        : null;

  const renderItem = useCallback(
    ({ item }: { item: CitizenReport }) => <ReportCardItem report={item} />,
    [],
  );

  const listHeader = <View style={{ gap: 16, marginBottom: view === 'map' && visibleReports.length ? 12 : 0 }}>
    <ScreenHeader
      eyebrow="GESTIÓN · PROVINCIA"
      title="Reportes de la comunidad."
      description="Ubica y consulta hechos reportados en Santo Domingo de los Tsáchilas. No modifican el índice preventivo."
    />
    <Card>
      <Label>Modo de reportes</Label>
      <Segmented<ReportMode> label="Modo de reportes" value={mode}
        onChange={value => {
          setMode(value);
          announceImportant(value === 'demonstration' ? 'Modo Demostración seleccionado.' : 'Modo Reportes reales seleccionado.');
        }}
        options={[
          { value: 'demonstration', label: 'Demostración' }, { value: 'real', label: 'Reportes reales' },
        ]} />
      <Body muted>{mode === 'demonstration' ? 'Las pruebas se guardan y consultan separadas de los reportes reales.'
        : 'Solo publicaciones aprobadas. La moderación revisa el contenido; no confirma que el incidente ocurrió.'}</Body>
      <Label>Acción de reportes</Label>
      <Segmented<'map' | 'new'> label="Acción de reportes" value={view}
        onChange={value => {
          setView(value);
          announceImportant(value === 'map' ? 'Mostrando consulta de reportes.' : 'Mostrando formulario de nuevo reporte.');
        }}
        options={[
          { value: 'map', label: 'Ver reportes' }, { value: 'new', label: 'Nuevo reporte' },
        ]} />
      {!server ? <Body>Activa Servidor Vigía en Favoritas para enviar o consultar. Puedes explorar las zonas sin conexión.</Body>
        : <Body muted>Se usa el servidor configurado en Favoritas. El respaldo del mapa preventivo no cambia este destino.</Body>}
    </Card>

    <Card style={{ padding: 12 }}>
      <View style={s.row}>
        <Button
          label={showZoneList ? 'Ocultar selector accesible de zonas' : 'Elegir zona en lista accesible'}
          secondary={!showZoneList}
          hint="Permite elegir cualquiera de las 732 zonas provinciales sin tocar el mapa"
          onPress={() => setShowZoneList(v => !v)}
        />
        <Button
          label={showMap ? 'Ocultar mapa interactivo' : 'Mostrar mapa interactivo'}
          secondary
          hint="Evita quedar dentro del visor cartográfico al navegar con lector de pantalla"
          onPress={() => setShowMap(v => !v)}
        />
      </View>
      {showMap ? <>
        <ReportMap
          territory={territory}
          reports={reports}
          selectedId={zone?.id || null}
          onMessage={handleMapMessage}
          showTiles={showTiles}
          onTileStatus={setTileError}
          reducedMotion={reducedMotion}
        />
        <SwitchRow
          label="Mapa base en línea"
          hint="Activa o desactiva el fondo cartográfico de OpenStreetMap"
          value={showTiles}
          onValueChange={next => { setShowTiles(next); if (!next) setTileError(false); }}
        />
        {tileError && showTiles ? <Body muted>No se pudo cargar el fondo OpenStreetMap. Las zonas y los reportes siguen disponibles.</Body> : null}
      </> : <Body muted>Mapa interactivo oculto. Usa el selector accesible de zonas, la zona del mapa preventivo o coordenadas.</Body>}
      <Body muted>Toca una zona o usa la lista accesible. Los símbolos identifican categorías y recepción pendiente de revisión; no son niveles preventivos ni incidentes confirmados. Varios reportes de una zona pueden superponerse.</Body>
      <View style={s.row}>
        {Object.entries(reportLabels).map(([id, label]) => <Tag key={id} text={label} color={reportColors[id as ReportCategory]} />)}
      </View>
      <Body muted>{territory.metadata.source.attribution}. {territory.metadata.source.notice}</Body>
    </Card>

    <Card>
      <Label>Zona aproximada seleccionada</Label>
      <Button label={locating ? 'Buscando ubicación…' : 'Usar mi ubicación actual'} secondary disabled={locating} onPress={useLocation}
        hint="Solicita permiso de ubicación en primer plano y propone una zona para confirmar. Puedes elegir manualmente." />
      <Body muted>Tu ubicación puede ser distinta del lugar del incidente. Solo se envía la zona aproximada, sin coordenadas exactas.</Body>
      {proposed ? <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
        <Label>¿El incidente ocurrió aquí?</Label><Body>{proposed.zone.properties.label}</Body>
        {proposed.accuracy !== null ? <Body muted>Precisión indicada por el teléfono: aproximadamente {Math.round(proposed.accuracy)} m. Revisa la zona.</Body> : null}
        <Button label="Confirmar esta zona" onPress={() => { choose(proposed.zone, true); setProposed(null); }} />
        <Button label="Elegir otro lugar" secondary onPress={() => { setProposed(null); setShowMap(true); announceImportant('Elige el lugar del incidente en el mapa o la lista.'); }} />
      </View> : null}
      <View accessibilityLiveRegion="polite">
        <Body>{zone ? `${zone.properties.label} (hexágono H3 ${zone.id}, referencia aproximada en la provincia)` : 'Ninguna. Elige un lugar en el mapa o en el selector accesible.'}</Body>
      </View>
      <FieldError message={locationError} />
      {app.selected?.properties.subscription_cell ? <Button label="Usar zona del mapa preventivo" secondary
        onPress={() => choose(zoneById.get(app.selected?.properties.subscription_cell || '') || null, true)} /> : null}
      {showZoneList ? <View style={{ gap: 10, paddingTop: 4 }}>
        <Label>Buscar zona provincial (732 disponibles; muestra hasta {MAX_ACCESSIBLE_ZONES})</Label>
        <TextInput
          style={s.input}
          accessibilityLabel="Buscar zona provincial por nombre o código H3"
          placeholder="Ej. 8766d3 o nombre de zona"
          placeholderTextColor={colors.muted}
          value={zoneQuery}
          onChangeText={setZoneQuery}
        />
        <SwitchRow
          label={`Solo zonas con reportes cargados (${reportCountsByZone.size})`}
          value={onlyZonesWithReports}
          onValueChange={setOnlyZonesWithReports}
        />
        {matchingZones.length === 0 ? <Body muted>No hay zonas que coincidan con ese filtro.</Body> : null}
        <View style={{ gap: 8 }}>
          {matchingZones.map(candidate => {
            const isSelected = zone?.id === candidate.id;
            const count = reportCountsByZone.get(candidate.id) || 0;
            return <Pressable
              key={candidate.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${candidate.properties.label}, código H3 ${candidate.id}${count ? `, ${count} reportes` : ''}`}
              onPress={() => choose(candidate, true)}
              style={({ pressed }) => [{
                minHeight: 48, padding: 12, borderRadius: 12,
                borderWidth: isSelected ? 2 : 1,
                borderColor: isSelected ? colors.ink : colors.line,
                backgroundColor: isSelected ? colors.soft : colors.paper,
                gap: 4, opacity: pressed ? 0.8 : 1,
              }]}>
              <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '700' }}>{candidate.properties.label}</Text>
              <Body muted>Hexágono H3 {candidate.id}{count ? ` · ${count} reporte(s)` : ''}</Body>
            </Pressable>;
          })}
        </View>
      </View> : null}
      <Button label={coordinates ? 'Ocultar entrada por coordenadas' : 'Elegir zona por coordenadas'} secondary onPress={() => setCoordinates(value => !value)} />
      {coordinates ? <>
        <Label>Latitud</Label>
        <TextInput accessibilityLabel="Latitud para elegir zona" style={s.input} value={latitude} onChangeText={setLatitude}
          placeholder="Latitud, por ejemplo -0.25" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" />
        <Label>Longitud</Label>
        <TextInput accessibilityLabel="Longitud para elegir zona" style={s.input} value={longitude} onChangeText={setLongitude}
          placeholder="Longitud, por ejemplo -79.17" placeholderTextColor={colors.muted} keyboardType="numbers-and-punctuation" />
        <Button label="Seleccionar zona" onPress={() => choose(latitude.trim() && longitude.trim()
          ? zoneAt(territory, Number(longitude.replace(',', '.')), Number(latitude.replace(',', '.'))) : null, true)} />
        <Body muted>Las coordenadas solo se usan aquí para elegir una zona. Se envía el identificador de la zona aproximada.</Body>
      </> : null}
    </Card>

    {view === 'new' ? <Card>
      <Tag text={mode === 'demonstration' ? 'NUEVO REPORTE DE DEMOSTRACIÓN' : 'NUEVO REPORTE REAL'} />
      <Label>Situación observada</Label>
      <Segmented<ReportCategory> label="Situación observada" value={category} onChange={value => {
        setCategory(value);
        announceImportant('Categoría seleccionada: ' + reportLabels[value] + '.');
      }}
        options={Object.entries(reportLabels).map(([value, label]) => ({ value: value as ReportCategory, label }))} />
      <Label>Describe lo observado</Label>
      <TextInput style={[s.input, { minHeight: 110, textAlignVertical: 'top' }]} multiline maxLength={500}
        accessibilityLabel="Descripción sin datos personales"
        accessibilityHint="Hasta 500 caracteres. No incluyas nombres, teléfonos ni direcciones exactas."
        placeholder="Sin nombres, teléfonos, direcciones ni solicitudes de emergencia."
        placeholderTextColor={colors.muted}
        value={description} onChangeText={setDescription} />
      <Body muted>La descripción se conserva para una futura revisión. El mapa público muestra solo categoría, zona, fechas y estado.</Body>
      {missingForSubmit ? <Body muted>Pendiente para enviar: {missingForSubmit}</Body> : null}
      <Button label={send.status === 'sending' ? 'Enviando…' : mode === 'demonstration' ? 'Enviar demostración' : 'Enviar reporte real'}
        disabled={Boolean(missingForSubmit) || send.status === 'sending'} onPress={submit} />
      {send.status === 'sent' ? <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
        <Tag text={send.mode === 'demonstration' ? 'DEMOSTRACIÓN RECIBIDA' : 'REPORTE REAL RECIBIDO'} />
        <Body>{send.mode === 'demonstration' ? 'Prueba guardada por separado.'
          : send.publication === 'approved' ? 'Contenido aprobado para publicar; el hecho sigue sin verificar.'
            : send.publication === 'rejected' || send.publication === 'withdrawn' ? 'Recibido. Su publicación no está habilitada.'
              : 'Recibido para moderación. Aún no aparece públicamente.'} Código: {send.id}. Zona: {zoneById.get(send.zone)?.properties.label || send.zone}.</Body>
      </View> : send.status === 'error' ? <FieldError message={send.error} /> : null}
    </Card> : <Card>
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
      <Button label="Actualizar reportes" secondary disabled={!server || state.loading} onPress={() => refresh(true)} />
    </Card>}
  </View>;

  const listFooter = <View style={{ gap: 12, marginTop: 4 }}>
    {view === 'map' && state.page?.next_cursor ? <Button label="Cargar más reportes" disabled={state.loading}
      onPress={() => setQueryState(prev => ({ ...prev, cursor: state.page?.next_cursor || undefined }))} /> : null}
    {view === 'map' && zone ? <Button label="Mostrar listado de toda la provincia" secondary
      onPress={() => { setZone(null); announceImportant('Mostrando reportes de toda la provincia.'); }} /> : null}
    <Body muted>Vigía no atiende emergencias. Si hay personas en peligro inmediato, comunícate con el ECU 911.</Body>
    <ScreenFootnote />
  </View>;

  return <ScreenFrame sourceLabel={mode === 'demonstration' ? 'REPORTES · DEMOSTRACIÓN' : 'REPORTES REALES · SIN REVISAR'}>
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
