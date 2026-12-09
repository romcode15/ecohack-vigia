import { useEffect, useMemo, useRef, useState } from 'react';
import { reportMapDocument, reportMapPayload } from './report-map-document';
import type { ReportMapProps } from './ReportMap';

export default function ReportMap({ territory, reports, selectedId, onMessage }: ReportMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const document = useMemo(() => reportMapDocument(), []);
  const payload = useMemo(() => reportMapPayload(territory, reports, selectedId), [territory, reports, selectedId]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'vigia:ready') setReady(true);
      else onMessage(event.data);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onMessage]);
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage(payload, '*'); }, [ready, payload]);
  return <iframe ref={frame} title="Mapa provincial de reportes ciudadanos" srcDoc={document}
    onLoad={() => setReady(true)} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
    style={{ height: 330, width: '100%', border: 0, borderRadius: 17 }} />;
}
