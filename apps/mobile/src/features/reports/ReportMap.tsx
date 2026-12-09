import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { CitizenReport, ReportTerritory } from '../../domain/reports.ts';
import { reportMapDocument, reportMapPayload } from './report-map-document';

export type ReportMapProps = {
  territory: ReportTerritory; reports: CitizenReport[]; selectedId: string | null;
  onMessage: (value: unknown) => void;
};
export default function ReportMap({ territory, reports, selectedId, onMessage }: ReportMapProps) {
  const ref = useRef<WebView<Record<never, never>>>(null);
  const [ready, setReady] = useState(false);
  const source = useMemo(() => ({ html: reportMapDocument() }), []);
  const payload = useMemo(() => reportMapPayload(territory, reports, selectedId), [territory, reports, selectedId]);
  useEffect(() => {
    if (ready) ref.current?.injectJavaScript('window.vigiaReportRender(' + JSON.stringify(payload).replace(/</g, '\\u003c') + ');true;');
  }, [payload, ready]);
  return <View style={{ height: 330, overflow: 'hidden', borderRadius: 17 }}>
    <WebView<Record<never, never>> ref={ref} source={source} originWhitelist={['*']}
      userAgent="VigiaPrototype/0.1 (educational)" javaScriptEnabled setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={request => {
        if (request.url.startsWith('about:')) return true;
        if (request.url === 'https://www.openstreetmap.org/copyright') void Linking.openURL(request.url);
        return false;
      }} onMessage={event => {
        let value: any;
        try { value = JSON.parse(event.nativeEvent.data); } catch { return; }
        if (value?.type === 'vigia:ready') setReady(true);
        else onMessage(value);
      }} />
  </View>;
}
