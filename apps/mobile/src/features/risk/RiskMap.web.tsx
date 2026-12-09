import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { RiskCollection } from '../../domain/risk.ts';
import {
  mapDocument, mapPayload, mapUpdatePayload, selectedCellFromMessage, tileErrorFromMessage,
} from './map-document';
import type { RiskMapProps } from './RiskMap';

export default memo(function RiskMap({
  data, asOf, selectedId, onSelect, showTiles, onTileStatus, reducedMotion = false, centerSelected = false,
}: RiskMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const sentData = useRef<RiskCollection | null>(null);
  const document = useMemo(() => mapDocument(reducedMotion), [reducedMotion]);
  useEffect(() => { sentData.current = null; }, [document]);

  const payload = useMemo(() => {
    const needsFull = sentData.current !== data;
    return needsFull
      ? mapPayload(data, asOf, selectedId, showTiles, { centerSelected })
      : mapUpdatePayload(data, asOf, selectedId, showTiles, { centerSelected });
  }, [data, asOf, selectedId, showTiles, centerSelected]);

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'vigia:ready') {
        sentData.current = null;
        setReady(true);
      }
      const tileErr = tileErrorFromMessage(event.data);
      if (tileErr !== null) onTileStatus?.(tileErr);
      const id = selectedCellFromMessage(event.data, data);
      if (id) onSelect(id);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [data, onSelect, onTileStatus]);

  useEffect(() => {
    if (!ready) return;
    sentData.current = data;
    frame.current?.contentWindow?.postMessage(payload, '*');
  }, [payload, ready, data]);

  return <iframe ref={frame} title="Mapa preventivo por zonas" srcDoc={document} onLoad={() => setReady(true)}
    sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
    style={{ height: 320, width: '100%', border: 0, borderRadius: 17 }} />;
});
