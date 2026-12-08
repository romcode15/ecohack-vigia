import { useEffect, useMemo, useRef, useState } from 'react';
import { mapDocument, mapPayload, selectedCellFromMessage } from './map-document';
import type { RiskMapProps } from './RiskMap';

export default function RiskMap({ data, asOf, selectedId, onSelect, showTiles }: RiskMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const document = useMemo(() => mapDocument(), []);
  const payload = useMemo(() => mapPayload(data, asOf, selectedId, showTiles), [data, asOf, selectedId, showTiles]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'vigia:ready') setReady(true);
      const id = selectedCellFromMessage(event.data, data);
      if (id) onSelect(id);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [data, onSelect]);
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage(payload, '*'); }, [payload, ready]);
  return <iframe ref={frame} title="Mapa de celdas de demostración" srcDoc={document} onLoad={() => setReady(true)}
    sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
    style={{ height: 320, width: '100%', border: 0, borderRadius: 17 }} />;
}
