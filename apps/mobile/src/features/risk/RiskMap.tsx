import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { mapDocument, mapPayload, selectedCellFromMessage } from './map-document';
import type { RiskCollection } from '../../domain/risk.ts';

export type RiskMapProps = {
  data: RiskCollection; asOf: string; selectedId: string | null;
  onSelect: (id: string) => void; showTiles: boolean;
};
export default function RiskMap({ data, asOf, selectedId, onSelect, showTiles }: RiskMapProps) {
  // WebView 14 defaults its extra-props generic to undefined, yielding never under strict TS.
  const webview = useRef<WebView<Record<never, never>>>(null);
  const [ready, setReady] = useState(false);
  const source = useMemo(() => ({ html: mapDocument() }), []);
  const payload = useMemo(() => mapPayload(data, asOf, selectedId, showTiles), [data, asOf, selectedId, showTiles]);
  useEffect(() => {
    if (!ready) return;
    const encoded = JSON.stringify(payload).replace(/</g, '\\u003c');
    webview.current?.injectJavaScript('window.vigiaRender(' + encoded + ');true;');
  }, [payload, ready]);
  return <View style={{ height: 320, overflow: 'hidden', borderRadius: 17 }}>
    <WebView<Record<never, never>> ref={webview} source={source} originWhitelist={['*']}
      userAgent="VigiaDemo/0.1 (educational prototype)"
      javaScriptEnabled setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={request => {
        if (request.url.startsWith('about:')) return true;
        if (request.url === 'https://www.openstreetmap.org/copyright') void Linking.openURL(request.url);
        return false;
      }}
      onMessage={event => {
        let value: unknown;
        try { value = JSON.parse(event.nativeEvent.data); } catch { return; }
        if (typeof value === 'object' && value !== null && (value as { type?: string }).type === 'vigia:ready') setReady(true);
        const id = selectedCellFromMessage(value, data);
        if (id) onSelect(id);
      }} />
  </View>;
}
