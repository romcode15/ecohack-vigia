import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { RiskCollection } from '../../domain/risk.ts';
import {
  mapPayload, mapUpdatePayload, selectedCellFromMessage, tileErrorFromMessage,
} from './map-document';
import type { RiskMapProps } from './RiskMap';

export default memo(function RiskMap({
  data, asOf, selectedId, onSelect, showTiles, onTileStatus, reducedMotion = false, centerSelected = false,
  paletteVersion = 0,
}: RiskMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [readyEpoch, setReadyEpoch] = useState(0);
  const sentData = useRef<RiskCollection | null>(null);
  const document = useMemo(() => '/maps/risk' + (reducedMotion ? '-reduced' : '') + '.html', [reducedMotion]);
  useEffect(() => { sentData.current = null; }, [document]);

  const payload = useMemo(() => {
    const needsFull = sentData.current !== data;
    return needsFull
      ? mapPayload(data, asOf, selectedId, showTiles, { centerSelected })
      : mapUpdatePayload(data, asOf, selectedId, showTiles, { centerSelected });
  }, [data, asOf, selectedId, showTiles, centerSelected, readyEpoch, paletteVersion]);

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'vigia:ready') {
        sentData.current = null;
        setReadyEpoch(value => value + 1);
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
    if (!readyEpoch) return;
    sentData.current = data;
    frame.current?.contentWindow?.postMessage(payload, '*');
  }, [payload, readyEpoch, data]);

  return <iframe ref={frame} title="Mapa preventivo por zonas" src={document} referrerPolicy="origin" onLoad={() => {
    sentData.current = null;
    setReadyEpoch(value => value + 1);
  }}
    style={{ height: 320, width: '100%', border: 0, borderRadius: 17 }} />;
});
