'use strict';
const el = id => document.getElementById(id);
let csrf = '';
let me = null;
const labels = { pending: 'Pendiente', approved: 'Aprobado para publicar', rejected: 'Rechazado', withdrawn: 'Retirado', waiting: 'Sin analizar', processing: 'Analizando', done: 'Análisis completado', error: 'Análisis no disponible', human_override: 'Decisión humana vigente' };
const messages = { invalid_credentials: 'Usuario o contraseña incorrectos.', rate_limited: 'Demasiados intentos. Espera unos minutos.', stale_decision: 'Otra revisión cambió este reporte. Actualiza antes de decidir.', unauthorized: 'La sesión terminó. Vuelve a ingresar.', invalid_csrf: 'La sesión cambió. Vuelve a ingresar.', username_exists: 'El usuario ya existe.', password_length: 'La contraseña debe tener entre 12 y 128 caracteres.' };
function note(text) { el('message').textContent = text; }
async function api(path, body) {
    const response = await fetch('/api/v1/staff' + path, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json', 'X-Vigia-CSRF': csrf } : {}, body: body ? JSON.stringify(body) : undefined });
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
        card.append(text('h3', (r.data_mode === 'demonstration' ? 'Demostración · ' : '') + ({ flood: 'Inundación', landslide: 'Derrumbe', road: 'Vía o puente' }[r.hazard])));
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
        auditButton.className = 'secondary';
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
    el('users').append(row);
} }
el('login-form').addEventListener('submit', async (e) => { e.preventDefault(); const button = e.target.querySelector('button'); button.disabled = true; try {
    const data = await api('/login', { username: el('username').value.trim(), password: el('password').value });
    el('password').value = '';
    me = data.user;
    csrf = data.csrf_token;
    show();
    note('Sesión iniciada.');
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
el('refresh').addEventListener('click', () => reports().catch(e => note(e.message)));
api('/me').then(async (data) => { me = data.user; csrf = data.csrf_token; show(); await reports(); await users(); }).catch(e => { show(); if (e.message !== messages.unauthorized)
    note(e.message); });
