import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublicIncident } from '../apps/mobile/src/domain/incidents.ts';
import { parseAlertPage, parseAlertDetail } from '../apps/mobile/src/domain/alerts.ts';
import { parseReportPage } from '../apps/mobile/src/domain/reports.ts';

const cell = '8766d3680ffffff', reportId = 'rep_' + '1'.repeat(32), incidentId = 'inc_' + '2'.repeat(32);
const incident = { incident_id: incidentId, report_id: reportId, data_mode: 'real', cell_id: cell,
  effect: 'road_closed', attention: 'pending', validity: 'expired', evidence_at: '2026-12-10T15:00:00Z',
  reviewed_at: '2026-12-10T15:10:00Z', valid_until: '2026-12-10T21:00:00Z', resolved_at: null,
  version: 1, provisional: true, review_label: 'Reporte ciudadano revisado por coordinación', notice: 'Vencido no significa resuelto.' };
const original = { title: 'Vía totalmente cerrada', text: 'Reporte ciudadano revisado por coordinación.',
  kind: 'incident', effect: 'road_closed', incident_id: incidentId, notice_revision: 1, data_mode: 'real',
  provenance: 'citizen_report_reviewed_by_staff', reference_time: incident.evidence_at, evidence_at: incident.evidence_at,
  reviewed_at: incident.reviewed_at, created_at: incident.reviewed_at, valid_until: incident.valid_until,
  rule_version: 'incidents-1', hazard: null, level: null, horizon_hours: null, run_id: null, provisional: true, coverage: 'reported_area' };
const alert = { id: 'evt_' + '3'.repeat(32), episode_id: 'ep_' + '4'.repeat(32), version: 1, zones: [cell], status: 'expired', opened_at: null, original };
const page = { schema_version: 'alerts-2', alerts: [alert], next_cursor: null, current: [], generated_at: '2026-12-10T22:00:00Z', emission_status: 'in_app', push_enabled: false, notice: 'Consulta propia.' };

test('F4 conserva separados atención, vigencia y moderación de contenido', () => {
  assert.ok(isPublicIncident(incident));
  assert.ok(!isPublicIncident({ ...incident, attention: 'safe' }));
  assert.ok(!isPublicIncident({ ...incident, resolved_at: null, attention: 'resolved' }));
  const territory = { features: [{ id: cell }] };
  const report = { report_id: reportId, hazard: 'road', cell_id: cell, reported_at: incident.evidence_at,
    received_at: incident.reviewed_at, review_status: 'pending', publication_status: 'approved', moderation_source: 'staff', data_mode: 'real', incident };
  const collection = { reports: [report], data_mode: 'real', next_cursor: null, generated_at: page.generated_at, review_available: true };
  assert.equal(parseReportPage(collection, 'real', territory).reports[0].incident.attention, 'pending');
  assert.throws(() => parseReportPage({ ...collection, reports: [{ ...report, incident: { ...incident, report_id: 'rep_' + '5'.repeat(32) } }] }, 'real', territory));
});

test('F4 aviso de gestión no toma nivel ni horizonte del modelo y exige alerts-2', () => {
  assert.equal(parseAlertPage(page).alerts[0].original.horizon_hours, null);
  assert.throws(() => parseAlertPage({ ...page, schema_version: 'alerts-1' }));
  for (const change of [{ level: 'high' }, { horizon_hours: 6 }, { hazard: 'flood' }, { data_mode: 'demonstration' }]) {
    assert.throws(() => parseAlertPage({ ...page, alerts: [{ ...alert, original: { ...original, ...change } }] }));
  }
  const detail = { schema_version: 'alerts-2', alert, history: [alert], current: [], incident_current: incident, generated_at: page.generated_at, push_enabled: false };
  assert.equal(parseAlertDetail(detail).incident_current.validity, 'expired');
  assert.throws(() => parseAlertDetail({ ...detail, incident_current: { ...incident, incident_id: 'inc_' + '6'.repeat(32) } }));
});

test('F4 publicación retirada se muestra redactada sin zona, efecto ni evidencia', () => {
  const withdrawn = { ...alert, status: 'withdrawn', zones: [], original: { kind: 'incident_withdrawn',
    title: 'Publicación retirada', text: 'La publicación fue retirada.', data_mode: 'real', created_at: original.created_at,
    valid_until: original.valid_until, provenance: 'publication_withdrawn' } };
  assert.equal(parseAlertPage({ ...page, alerts: [withdrawn] }).alerts[0].zones.length, 0);
  assert.throws(() => parseAlertPage({ ...page, alerts: [{ ...withdrawn, zones: [cell] }] }));
});
