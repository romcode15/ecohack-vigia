# Incidentes revisados · incidents-1 y alerts-2

F4 implementa gestión provincial con evidencia aceptada por personal, independiente del índice preventivo del Damas. [Decisión 0013](../decisions/0013-incidentes-revisados-f4.md) · [Guía local](../team/F4_INCIDENTS_LOCAL.md).

## Entidades y autorización

PostgreSQL 0006 añade `staff_permissions`, `incident_coordination`, `incident_rule_versions`, `incidents`, `incident_reviews`, `incident_status_events` e `incident_commands`. Son tablas privadas con RLS, sin acceso directo para `anon`/`authenticated`. El administrador gestiona `review_incidents`, incluido su propio permiso; un moderador no puede concedérselo. La cuenta debe seguir activa y su sesión válida. Gemini no tiene ese permiso ni una ruta para aceptar evidencia.

El reporte debe tener contenido aprobado y una zona provincial H3 r7 válida. La categoría del reporte no determina el efecto: un reporte de derrumbe puede respaldar una vía totalmente cerrada. Un reporte sin zona utilizable no se convierte en un incidente localizado por suposición. Se conserva un incidente por reporte; no se fusionan automáticamente reportes de lugares o hechos parecidos. El equipo debe rechazar duplicados de contenido o evitar revisarlos dos veces como incidentes independientes.

Las escrituras usan sesión de personal, origen/CSRF existente, cuerpo máximo de 8192 bytes, campos cerrados y `request_key` UUID. La revisión también exige una ventana de coordinación vigente. La atención puede registrarse fuera de esa ventana, sin emitir mensajes nuevos. Lectura pública no requiere cuenta.

## Estados separados

| Campo | Significado |
| --- | --- |
| Publicación | `report_publications.status`; la aprobación permite mostrar contenido, no certifica el hecho |
| Revisión | `accepted` o `withdrawn`; aceptación humana con base privada, actor, fecha y versiones |
| Atención | `pending`, `in_progress`, `resolved`; cambiarla no renueva la evidencia |
| Vigencia | `current` o `expired`, calculada desde la fecha de evidencia aceptada; vencido no significa resuelto ni seguro |
| Coordinación | Ventana explícita hasta `active_until`; su expiración no detiene prevención ni recepción/moderación de contenido |

Fuentes admitidas: confirmación del reportante, observación registrada por personal, documento oficial u otro documento. `reference` y `notes` son privados. No se descarga una URL ni se analizan fotos; estas funciones no están implementadas aquí. La revisión declara su fundamento, no una certificación de campo.

Política inmutable y provisional `incidents-1`: desbordamiento activo 60 min, vía cerrada 6 h, puente sin paso 24 h. Fecha futura rechazada. Evidencia antigua puede guardarse ya vencida, sin aviso. Renovar requiere fecha posterior e información nueva: modificar solo la revisión o repetir el fundamento con otra fecha se rechaza. La renovación sin cambio de efecto actualiza la consulta, sin otra versión de aviso; si nunca hubo un aviso por evidencia vigente, la primera reconfirmación vigente sí puede crearlo.

Resolver registra fecha del cambio y conserva evidencia/vigencia anteriores. Una situación nueva tras resolución necesita otro reporte. Retirar/rechazar publicación oculta el incidente público, redacta sus avisos ciudadanos y cancela trabajos, conservando auditoría. Reaprobar contenido no restaura la revisión; aceptar evidencia nueva sí permite reactivarla.

## Rutas

| Ruta | Acceso y resultado |
| --- | --- |
| `GET /api/v1/staff/incident-permissions` | Personal: su permiso; el administrador obtiene IDs de revisores para gestionarlos |
| `PUT /api/v1/staff/users/{id}/incident-review` | Administrador; `{enabled: boolean}` estricto |
| `GET/PUT /api/v1/staff/coordination` | Lectura de personal, escritura de administrador; versión, UUID, activo y ventana de 1–480 min |
| `GET /api/v1/staff/reports/{id}/incident` | Revisor autorizado; incidente y su historial privado, o ninguno |
| `POST /api/v1/staff/reports/{id}/incident-review` | Revisor y coordinación; versión, UUID, efecto, evidencia y motivo |
| `GET /api/v1/staff/incidents/{id}` | Revisor; evidencia y auditoría privadas |
| `POST /api/v1/staff/incidents/{id}/attention` | Revisor; versión, UUID, atención y motivo |
| `GET /api/v1/incidents/coordination` | Disponibilidad pública de revisión, sin identidad del personal |
| `GET /api/v1/incidents?limit=30&cursor=inc_…` | Solo revisiones reales publicables; máximo 100 por página, fecha/ID descendente |
| `GET /api/v1/incidents/{id}` | Proyección pública; 404 para modo demostración o contenido retirado |

Ejemplo de aceptación, exclusivamente ilustrativo:

```json
{
  "request_key": "83f96ee6-7397-4e64-bdb8-03898ccdb6ea",
  "version": 0,
  "effect": "road_closed",
  "evidence": {
    "at": "2026-12-10T16:00:00Z",
    "source": "reporter_confirmation",
    "reference": "Referencia privada de la confirmación",
    "notes": "Información nueva revisada por una persona"
  },
  "reason": "Motivo de aceptación"
}
```

Respuesta de operación: ID, versión y si fue un reintento reconocido. La misma clave/cuerpo/actor no repite cambios; reutilizarla con otros datos genera 409. Otra versión ya guardada genera 409. Publicación, incidente, revisión, auditoría, aviso, destinatarios y outbox mantienen un orden de bloqueo y transacción consistente.

## Proyección pública y bandeja

La proyección contiene ID, reporte, zona aproximada, efecto, atención, vigencia, fechas de evidencia/revisión/vencimiento/resolución, versión, aviso de limitaciones y parámetros provisionales. Nunca referencia/nota privada, nombre del revisor, descripción del reporte o datos personales. `GET /reports` añade `incident` solo cuando corresponde y un objeto `coordination` separado; no cambia el significado de moderación.

La bandeja pasa a **`alerts-2`** para distinguir originales del modelo, gestión y retirada. Se conservan las rutas y las credenciales F2. El cliente nuevo acepta modelos `alerts-1`; los clientes antiguos de F3 deben actualizarse junto con la API porque no conocen los nuevos tipos.

- Modelo: formato previo, con amenaza, horizonte e índice/nivel estimado.
- Gestión: `incident`, `incident_update` o `incident_resolved`; amenaza, nivel, horizonte y run del modelo son `null`. Incluye efecto, fechas y procedencia `citizen_report_reviewed_by_staff`.
- Retirada: `incident_withdrawn`, estado `withdrawn`, original redactado y zonas vacías. No devuelve el efecto ni la evidencia retirada.

El detalle añade `incident_current`, separado de lo comunicado originalmente. Una renovación no reescribe el original ni amplía su vigencia. La resolución tiene una vigencia de comunicación de 15 min desde el registro del cambio; no altera la vigencia de evidencia del incidente. No implica seguridad.

## Destinatarios y entrega

Celda del reporte y vecinas de primer orden dentro de la provincia; selección por favoritas aproximadas actuales, sin rutas ni seguimiento. Modos real/demostración se mantienen separados. Una nueva favorita no recibe avisos históricos. Cambios futuros de efecto pueden producir un aviso nuevo según preferencias.

La preferencia general gobierna gestión; las de horizonte 24 h solo gobiernan modelo. `updates` filtra cambios/resolución. La resolución solo se dirige al conjunto de destinatarios iniciales que todavía cumpla preferencias y zonas; no se dice que fueron personas alertadas. Las actualizaciones ordinarias respetan 15 min desde la creación de la versión previa; pasar a desbordamiento activo supera esa pausa.

Antes de procesar se revalidan contenido aprobado, revisión, coordinación, revisión material vigente, fechas, suscripción y preferencias. Retirada, resolución o cambio material cancelan pendientes anteriores. La baja de instalación conserva las cascadas F3. F4 solo usa el adaptador de prueba; no envía notificaciones externas. F6 deberá revalidar y registrar las etapas reales de proveedor, sin prometer entrega única ni lectura.

La auditoría privada permanece al retirar contenido. Las claves de operación se limpian después de 7 días al operar, y la bandeja conserva 30 días según F3. La política de archivo privado de 90 días tras resolución/retirada queda documentada; no hay un cron de borrado privado implementado. Nunca se exportan estas tablas privadas al dataset público.
