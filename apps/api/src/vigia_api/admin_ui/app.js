'use strict';
const el = id => document.getElementById(id);
let csrf = '';
let me = null;
let incidentAccess = { can_review: false, reviewers: [] };
let coordination = null;
const labels = { pending: 'Pendiente', approved: 'Aprobado para publicar', rejected: 'Rechazado', withdrawn: 'Retirado', waiting: 'Sin analizar', processing: 'Analizando', done: 'Análisis completado', error: 'Análisis no disponible', human_override: 'Decisión humana vigente' };
const messages = { invalid_credentials: 'Usuario o contraseña incorrectos.', rate_limited: 'Demasiados intentos. Espera unos minutos.', stale_decision: 'Otra revisión cambió este reporte. Actualiza antes de decidir.', unauthorized: 'La sesión terminó. Vuelve a ingresar.', invalid_csrf: 'La sesión cambió. Vuelve a ingresar.', username_exists: 'El usuario ya existe.', password_length: 'La contraseña debe tener entre 12 y 128 caracteres.' };
Object.assign(messages, {
    incident_review_permission_required: 'El administrador debe conceder el permiso de revisión de evidencia.',
    report_coordination_inactive: 'No hay una ventana activa de revisión de reportes. Actualiza la disponibilidad.',
    incident_version_conflict: 'Otra operación cambió el incidente. Actualiza la evidencia antes de continuar.',
    incident_operation_conflict: 'Esta operación ya se usó con otros datos. Actualiza antes de reintentar.',
    new_evidence_required: 'Renovar requiere una fecha posterior e información nueva documentada.',
    evidence_in_future: 'La fecha de evidencia no puede estar en el futuro.',
    incident_requires_approved_content: 'El contenido debe estar aprobado antes de revisar su evidencia.',
    incident_not_open: 'Este incidente ya no está abierto para cambiar su atención.'
});
function note(text) { el('message').textContent = text; }
async function api(path, body, method = body ? 'POST' : 'GET') {
    const response = await fetch('/api/v1/staff' + path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json', 'X-Vigia-CSRF': csrf } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json();
    if (!response.ok) {
        if (response.status === 401) {
            me = null;
            csrf = '';
            show();
        }
        throw Error(messages[data.detail?.code] || 'No se pudo completar la operación. Revisa los campos y vuelve a intentar.');
    }
    return data;
}
function show() { el('login').hidden = !!me; el('workspace').hidden = !me; el('accounts').hidden = me?.role !== 'admin'; if (!me) {
    el('reports').replaceChildren();
    el('users').replaceChildren();
    incidentAccess = { can_review: false, reviewers: [] }; coordination = null;
}
else
    el('identity').textContent = me.username + ' · ' + (me.role === 'admin' ? 'Administrador' : 'Moderador'); }
function text(tag, value) { const node = document.createElement(tag); node.textContent = value; return node; }
function date(value) { return value ? new Date(value).toLocaleString('es-EC') : 'Sin fecha'; }
async function reports() {
    const status = el('status').value, mode = el('mode').value;
    const data = await api('/reports?status=' + status + '&data_mode=' + mode);
    if (!me || el('status').value !== status || el('mode').value !== mode)
        return;
    el('reports').replaceChildren();
    if (!data.reports.length)
        el('reports').append(text('p', 'No hay reportes para esta selección.'));
    for (const r of data.reports) {
        const card = document.createElement('article');
        card.append(text('h3', (r.data_mode === 'demonstration' ? 'Demostración · ' : '') + ({ flood: 'Inundación', landslide: 'Derrumbe', road: 'Vía o puente', sinkhole: 'Socavón', other: 'Otro' }[r.hazard])));
        card.append(text('p', labels[r.publication_status] + ' · ' + (labels[r.analysis_status] || r.analysis_status)));
        card.append(text('p', r.description));
        const detail = text('p', 'Zona aproximada: ' + r.cell_id + ' · Reportado: ' + date(r.reported_at) + ' · Recibido: ' + date(r.received_at));
        detail.className = 'details';
        card.append(detail);
        if (r.reason)
            card.append(text('p', 'Motivo anterior: ' + r.reason));
        const reason = document.createElement('textarea');
        reason.maxLength = 500;
        reason.setAttribute('aria-label', 'Motivo de la decisión para ' + r.report_id);
        reason.placeholder = 'Motivo obligatorio (mínimo 3 caracteres)';
        card.append(reason);
        for (const [decision, label] of [['approved', 'Aprobar publicación'], ['rejected', 'Rechazar'], ['withdrawn', 'Retirar publicación']]) {
            const button = text('button', label);
            button.className = decision === 'approved' ? 'primary' : 'secondary danger';
            button.addEventListener('click', async () => { if (reason.value.trim().length < 3) {
                note('Escribe el motivo de la decisión.');
                reason.focus();
                return;
            } button.disabled = true; try {
                await api('/reports/' + r.report_id + '/decision', { decision, reason: reason.value.trim(), version: r.version });
                note('Decisión guardada. ' + labels[decision] + '.');
                await reports();
            }
            catch (e) {
                note(e.message);
            }
            finally {
                button.disabled = false;
            } });
            card.append(button);
        }
        const auditButton = text('button', 'Ver historial');
        auditButton.className = 'tertiary';
        const audit = document.createElement('div');
        auditButton.addEventListener('click', async () => { try {
            const data = await api('/reports/' + r.report_id + '/audit');
            audit.replaceChildren();
            for (const a of data.events)
                audit.append(text('p', date(a.created_at) + ' · ' + (a.actor_username || a.actor_id) + ' · ' + (labels[a.action] || a.action) + ' · ' + a.reason));
            if (!data.events.length)
                audit.append(text('p', 'Sin decisiones registradas.'));
        }
        catch (e) {
            note(e.message);
        } });
        card.append(auditButton, audit);
        if (incidentAccess.can_review) incidentEditor(card, r);
        el('reports').append(card);
    }
}
async function users() { if (me?.role !== 'admin')
    return; const data = await api('/users'); if (me?.role !== 'admin')
    return; el('users').replaceChildren(); for (const u of data.users) {
    const row = document.createElement('article');
    row.append(text('p', u.username + ' · ' + u.role + ' · ' + (u.active ? 'Activa' : 'Desactivada')));
    if (u.role === 'moderator') {
        const button = text('button', u.active ? 'Desactivar' : 'Activar');
        button.className = u.active ? 'secondary danger' : 'secondary';
        button.addEventListener('click', async () => { try {
            await api('/users/' + u.user_id + '/active', { active: !u.active });
            note('Acceso actualizado. Sus sesiones anteriores fueron revocadas.');
            await users();
        }
        catch (e) {
            note(e.message);
        } });
        row.append(button);
    }
    const enabled = incidentAccess.reviewers.includes(u.user_id);
    const grant = text('button', enabled ? 'Retirar permiso de evidencia a ' + u.username : 'Conceder permiso de evidencia a ' + u.username);
    grant.className = enabled ? 'tertiary danger' : 'tertiary';
    grant.addEventListener('click', async () => {
        grant.disabled = true;
        try { await api('/users/' + u.user_id + '/incident-review', { enabled: !enabled }, 'PUT');
            await incidentSettings(); await users(); await reports(); note('Permiso de revisión actualizado.');
        } catch (e) { note(e.message); } finally { grant.disabled = false; }
    });
    row.append(grant);
    el('users').append(row);
} }
el('login-form').addEventListener('submit', async (e) => { e.preventDefault(); const button = e.target.querySelector('button'); button.disabled = true; try {
    const data = await api('/login', { username: el('username').value.trim(), password: el('password').value });
    el('password').value = '';
    me = data.user;
    csrf = data.csrf_token;
    show();
    note('Sesión iniciada.');
    await incidentSettings();
    await reports();
    await users();
}
catch (e) {
    note(e.message);
}
finally {
    button.disabled = false;
} });
el('logout').addEventListener('click', async () => { try {
    await api('/logout', {});
    me = null;
    csrf = '';
    show();
    note('Sesión cerrada.');
}
catch (e) {
    note(e.message);
} });
el('user-form').addEventListener('submit', async (e) => { e.preventDefault(); try {
    await api('/users', { username: el('new-name').value, password: el('new-password').value });
    el('new-password').value = '';
    el('new-name').value = '';
    note('Moderador creado.');
    await users();
}
catch (e) {
    note(e.message);
} });
for (const id of ['status', 'mode'])
    el(id).addEventListener('change', () => reports().catch(e => note(e.message)));
el('refresh').addEventListener('click', () => incidentSettings().then(reports).catch(e => note(e.message)));
api('/me').then(async (data) => { me = data.user; csrf = data.csrf_token; show(); await incidentSettings(); await reports(); await users(); }).catch(e => { show(); if (e.message !== messages.unauthorized)
    note(e.message); });

function operationId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const value = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return [value.slice(0, 8), value.slice(8, 12), value.slice(12, 16), value.slice(16, 20), value.slice(20)].join('-');
}
function coordinating() { return !!coordination?.active && Date.parse(coordination.active_until) > Date.now(); }
function showCoordination() {
    if (!me) return;
    el('incident-access').textContent = incidentAccess.can_review ? 'Permiso para revisar evidencia: concedido.' : 'Permiso para revisar evidencia: no concedido.';
    el('coordination-state').textContent = coordinating() ? 'Revisión de reportes: coordinación activa hasta ' + date(coordination.active_until) : 'Revisión de reportes: sin coordinación en este momento.';
    el('coordination-controls').hidden = me.role !== 'admin';
}
async function incidentSettings() {
    const userId = me?.user_id;
    const [access, state] = await Promise.all([api('/incident-permissions'), api('/coordination')]);
    if (me?.user_id !== userId) return;
    incidentAccess = access; coordination = state; showCoordination();
}
const coordinationRetries = new Map();
for (const [id, active] of [['coordination-start', true], ['coordination-stop', false]]) {
    el(id).addEventListener('click', async () => {
        const button = el(id); button.disabled = true;
        try {
            const minutes = Number(el('coordination-minutes').value);
            if (!Number.isInteger(minutes) || minutes < 1 || minutes > 480) throw Error('Usa una ventana de 1 a 480 minutos.');
            const data = { version: coordination?.version || 0, active, minutes };
            const signature = JSON.stringify(data);
            if (!coordinationRetries.has(signature)) coordinationRetries.set(signature, { ...data, request_key: operationId() });
            const result = await api('/coordination', coordinationRetries.get(signature), 'PUT');
            if (!me) return;
            coordinationRetries.delete(signature); coordination = result; showCoordination();
            note('Disponibilidad de revisión actualizada.');
        } catch (e) { note(e.message); } finally { button.disabled = false; }
    });
}
setInterval(showCoordination, 10000);

function input(parent, caption, type = 'text', max = 300) {
    const label = text('label', caption), field = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') field.type = type;
    field.setAttribute('aria-label', caption);
    field.required = true; field.maxLength = max; label.append(field); parent.append(label); return field;
}
function select(parent, caption, options, initial = '') {
    const label = text('label', caption), field = document.createElement('select');
    field.setAttribute('aria-label', caption);
    field.required = true;
    for (const [value, name] of [['', 'Selecciona una opción'], ...options]) {
        const option = text('option', name); option.value = value; field.append(option);
    }
    field.value = initial; label.append(field); parent.append(label); return field;
}
const effects = [['road_closed', 'Vía totalmente cerrada'], ['bridge_impassable', 'Puente sin paso'], ['active_overflow', 'Desbordamiento activo']];
const attentionNames = { pending: 'Atención pendiente', in_progress: 'En atención', resolved: 'Resolución registrada' };
function incidentEditor(card, report) {
    const button = text('button', 'Evidencia y atención del incidente'); button.className = 'tertiary';
    const area = document.createElement('div'); card.append(button, area);
    button.addEventListener('click', async () => {
        button.disabled = true;
        try {
            const user = me?.user_id, value = await api('/reports/' + report.report_id + '/incident');
            if (me?.user_id !== user) return;
            area.replaceChildren();
            const row = value.incident;
            area.append(text('h4', 'Evidencia, atención y vigencia'));
            if (row) {
                area.append(text('p', attentionNames[row.attention] + ' · ' + (Date.parse(row.valid_until) > Date.now() ? 'Evidencia vigente' : 'Sin confirmación reciente') + ' · ' + (row.review_state === 'accepted' ? 'Revisión aceptada' : 'Publicación retirada')));
                area.append(text('p', 'Evidencia: ' + date(row.evidence_at) + ' · Revisión: ' + date(row.reviewed_at) + ' · Vence: ' + date(row.valid_until)));
                for (const event of value.events) area.append(text('p', 'Versión ' + event.version + ' · ' + event.action + ' · ' + date(event.created_at) + ' · ' + event.reason));
                for (const item of value.evidence) area.append(text('p', 'Base privada: ' + item.evidence_reference + ' · ' + item.evidence_notes));
            } else area.append(text('p', 'Sin evidencia aceptada para este reporte.'));
            if (report.publication_status !== 'approved' || row?.attention === 'resolved') {
                area.append(text('p', 'Para una nueva revisión se necesita contenido aprobado y un incidente abierto. Una situación nueva después de resolver requiere otro reporte.')); return;
            }
            area.append(text('p', 'Aceptar evidencia puede crear un aviso en la bandeja. No modifica el índice ni certifica el hecho en terreno. Vencido no significa resuelto ni seguro.'));
            const form = document.createElement('form');
            const effect = select(form, 'Efecto confirmado en la evidencia', effects, row?.effect || '');
            const at = input(form, 'Fecha y hora de la evidencia aceptada', 'datetime-local');
            const source = select(form, 'Base de la revisión', [['reporter_confirmation', 'Confirmación del reportante'], ['staff_observation', 'Observación registrada por personal'], ['official_document', 'Documento oficial'], ['other_document', 'Otra evidencia documentada']]);
            const reference = input(form, 'Referencia privada de evidencia');
            const notes = input(form, 'Información nueva y fundamento privado', 'textarea', 1000);
            const reason = input(form, 'Motivo de aceptación o renovación', 'textarea', 500);
            const submit = text('button', row ? 'Aceptar nueva evidencia' : 'Aceptar evidencia del incidente'); form.append(submit);
            let pending = null;
            form.addEventListener('submit', async event => {
                event.preventDefault(); submit.disabled = true;
                try {
                    if (!coordinating()) throw Error('Activa o actualiza la ventana de coordinación antes de revisar.');
                    const candidate = { version: row?.version || 0, effect: effect.value, evidence: { at: new Date(at.value).toISOString(), source: source.value, reference: reference.value.trim(), notes: notes.value.trim() }, reason: reason.value.trim() };
                    const signature = JSON.stringify(candidate);
                    if (!pending || pending.signature !== signature) pending = { signature, body: { ...candidate, request_key: operationId() } };
                    await api('/reports/' + report.report_id + '/incident-review', pending.body);
                    if (!me) return;
                    pending = null; note('Evidencia guardada. Revisa la vigencia y el estado actual; no equivale a una notificación recibida.');
                    button.click();
                } catch (e) { note(e.message); } finally { submit.disabled = false; }
            });
            area.append(form);
            if (row && row.review_state === 'accepted') {
                const attentionForm = document.createElement('form');
                const state = select(attentionForm, 'Estado de atención (no renueva evidencia)', Object.entries(attentionNames), row.attention);
                const basis = input(attentionForm, 'Motivo del cambio de atención', 'textarea', 500);
                const save = text('button', 'Guardar atención'); attentionForm.append(save); let pendingAttention = null;
                attentionForm.addEventListener('submit', async event => {
                    event.preventDefault(); save.disabled = true;
                    try {
                        const candidate = { version: row.version, attention: state.value, reason: basis.value.trim() }, signature = JSON.stringify(candidate);
                        if (!pendingAttention || pendingAttention.signature !== signature) pendingAttention = { signature, body: { ...candidate, request_key: operationId() } };
                        await api('/incidents/' + row.incident_id + '/attention', pendingAttention.body);
                        if (!me) return;
                        pendingAttention = null; note('Atención guardada. La fecha y vigencia de evidencia se conservan.'); button.click();
                    } catch (e) { note(e.message); } finally { save.disabled = false; }
                });
                area.append(attentionForm);
            }
        } catch (e) { note(e.message); } finally { button.disabled = false; }
    });
}
