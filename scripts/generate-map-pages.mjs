import { mkdir, writeFile } from 'node:fs/promises';
import { mapDocument } from '../apps/mobile/src/features/risk/map-document.ts';
import { reportMapDocument } from '../apps/mobile/src/features/reports/report-map-document.ts';
const folder = new URL('../apps/mobile/public/maps/', import.meta.url);
await mkdir(folder, { recursive: true });
for (const reduced of [false, true]) {
  const suffix = reduced ? '-reduced' : '';
  await writeFile(new URL('risk' + suffix + '.html', folder), mapDocument(reduced));
  await writeFile(new URL('reports' + suffix + '.html', folder), reportMapDocument(reduced));
}
