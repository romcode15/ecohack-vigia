import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { CitizenReport, ReportTerritory } from '../../domain/reports.ts';
import { tileErrorFromMessage } from '../risk/map-document';
import {
  reportMapDocument, reportMapInitPayload, reportMapUpdatePayload,
} from './report-map-document';

export type ReportMapProps = {
  territory: ReportTerritory; reports: CitizenReport[]; selectedId: string | null;
  onMessage: (value: unknown) => void;
  showTiles?: boolean;
  onTileStatus?: (error: boolean) => void;
  reducedMotion?: boolean;
};

export default memo(function ReportMap({
  territory, reports, selectedId, onMessage, showTiles = true, onTileStatus, reducedMotion = false,
}: ReportMapProps) {
  const ref = useRef<WebView<Record<never, never>>>(null);
  const [readyEpoch, setReadyEpoch] = useState(0);
  const initSent = useRef(false);
  const lastReports = useRef<CitizenReport[] | null>(null);
  const source = useMemo(() => ({ html: reportMapDocument(reducedMotion) }), [reducedMotion]);
  useEffect(() => { initSent.current = false; lastReports.current = null; }, [source]);

  const payload = useMemo(() => {
    if (!initSent.current) {
      return reportMapInitPayload(territory, reports, selectedId, showTiles);
    }
    return reportMapUpdatePayload({
      reports: lastReports.current !== reports ? reports : undefined,
      selectedId,
      showTiles,
    });
  }, [territory, reports, selectedId, showTiles, readyEpoch]);

  useEffect(() => {
    if (!readyEpoch) return;
    initSent.current = true;
    lastReports.current = reports;
    const encoded = JSON.stringify(payload).replace(/</g, '\\u003c');
    ref.current?.injectJavaScript('window.vigiaReportRender(' + encoded + ');true;');
  }, [payload, readyEpoch, reports]);

  return <View style={{ height: 330, overflow: 'hidden', borderRadius: 17 }}
    accessibilityLabel="Mapa provincial interactivo de reportes ciudadanos. Puedes usar el selector accesible de zonas debajo si usas lector de pantalla.">
    <WebView<Record<never, never>> ref={ref} source={source} originWhitelist={['*']}
      userAgent="Vigia/0.1.0 (+https://ecohack-vigia.vercel.app)" javaScriptEnabled setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={request => {
        if (request.url.startsWith('about:')) return true;
        if (request.url === 'https://www.openstreetmap.org/copyright') void Linking.openURL(request.url);
        return false;
      }} onMessage={event => {
        let value: any;
        try { value = JSON.parse(event.nativeEvent.data); } catch { return; }
        if (value?.type === 'vigia:ready') {
          initSent.current = false;
          lastReports.current = null;
          setReadyEpoch(value => value + 1);
          return;
        }
        const tileErr = tileErrorFromMessage(value);
        if (tileErr !== null) { onTileStatus?.(tileErr); return; }
        onMessage(value);
      }} />
  </View>;
});
