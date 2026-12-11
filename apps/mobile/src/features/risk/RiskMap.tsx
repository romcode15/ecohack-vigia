import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';
import {
  mapDocument, mapPayload, mapUpdatePayload, selectedCellFromMessage, tileErrorFromMessage,
} from './map-document';
import type { RiskCollection } from '../../domain/risk.ts';

export type RiskMapProps = {
  data: RiskCollection; asOf: string; selectedId: string | null;
  onSelect: (id: string) => void; showTiles: boolean;
  onTileStatus?: (error: boolean) => void;
  reducedMotion?: boolean;
  centerSelected?: boolean;
  /** Cambia con la apariencia: la paleta de niveles viaja en cada mensaje y se vuelve a enviar. */
  paletteVersion?: number;
};

export default memo(function RiskMap({
  data, asOf, selectedId, onSelect, showTiles, onTileStatus, reducedMotion = false, centerSelected = false,
  paletteVersion = 0,
}: RiskMapProps) {
  // WebView 14 defaults its extra-props generic to undefined, yielding never under strict TS.
  const webview = useRef<WebView<Record<never, never>>>(null);
  const [readyEpoch, setReadyEpoch] = useState(0);
  const sentData = useRef<RiskCollection | null>(null);
  const source = useMemo(() => ({ html: mapDocument(reducedMotion) }), [reducedMotion]);
  useEffect(() => { sentData.current = null; }, [source]);

  const payload = useMemo(() => {
    const needsFull = sentData.current !== data;
    return needsFull
      ? mapPayload(data, asOf, selectedId, showTiles, { centerSelected })
      : mapUpdatePayload(data, asOf, selectedId, showTiles, { centerSelected });
  }, [data, asOf, selectedId, showTiles, centerSelected, readyEpoch, paletteVersion]);

  useEffect(() => {
    if (!readyEpoch) return;
    sentData.current = data;
    const encoded = JSON.stringify(payload).replace(/</g, '\\u003c');
    webview.current?.injectJavaScript('window.vigiaRender(' + encoded + ');true;');
  }, [payload, readyEpoch, data]);

  return <View style={{ height: 320, overflow: 'hidden', borderRadius: 17 }}
    accessibilityLabel="Mapa interactivo preventivo por zonas. Si usas lector de pantalla, puedes utilizar la lista accesible de zonas debajo.">
    <WebView<Record<never, never>> ref={webview} source={source} originWhitelist={['*']}
      userAgent="Vigia/0.1.0 (+https://ecohack-vigia.vercel.app)"
      javaScriptEnabled setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={request => {
        if (request.url.startsWith('about:')) return true;
        if (request.url === 'https://www.openstreetmap.org/copyright') void Linking.openURL(request.url);
        return false;
      }}
      onMessage={event => {
        let value: unknown;
        try { value = JSON.parse(event.nativeEvent.data); } catch { return; }
        if (typeof value === 'object' && value !== null && (value as { type?: string }).type === 'vigia:ready') {
          sentData.current = null;
          setReadyEpoch(value => value + 1);
        }
        const tileErr = tileErrorFromMessage(value);
        if (tileErr !== null) onTileStatus?.(tileErr);
        const id = selectedCellFromMessage(value, data);
        if (id) onSelect(id);
      }} />
  </View>;
});
