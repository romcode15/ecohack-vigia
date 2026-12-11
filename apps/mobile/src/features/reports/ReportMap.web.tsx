import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CitizenReport } from '../../domain/reports.ts';
import { tileErrorFromMessage } from '../risk/map-document';
import {
  reportMapDocument, reportMapInitPayload, reportMapUpdatePayload,
} from './report-map-document';
import type { ReportMapProps } from './ReportMap';

export default memo(function ReportMap({
  territory, reports, selectedId, onMessage, showTiles = true, onTileStatus, reducedMotion = false,
}: ReportMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [readyEpoch, setReadyEpoch] = useState(0);
  const initSent = useRef(false);
  const lastReports = useRef<CitizenReport[] | null>(null);
  const document = useMemo(() => reportMapDocument(reducedMotion), [reducedMotion]);
  useEffect(() => { initSent.current = false; lastReports.current = null; }, [document]);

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
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'vigia:ready') {
        initSent.current = false;
        lastReports.current = null;
        setReadyEpoch(value => value + 1);
        return;
      }
      const tileErr = tileErrorFromMessage(event.data);
      if (tileErr !== null) { onTileStatus?.(tileErr); return; }
      onMessage(event.data);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onMessage, onTileStatus]);

  useEffect(() => {
    if (!readyEpoch) return;
    initSent.current = true;
    lastReports.current = reports;
    frame.current?.contentWindow?.postMessage(payload, '*');
  }, [readyEpoch, payload, reports]);

  return <iframe ref={frame} title="Mapa provincial de reportes ciudadanos" srcDoc={document}
    onLoad={() => {
      initSent.current = false;
      lastReports.current = null;
      setReadyEpoch(value => value + 1);
    }} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
    style={{ height: 330, width: '100%', border: 0, borderRadius: 17 }} />;
});
