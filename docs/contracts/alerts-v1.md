# Bandeja y motor de avisos · alerts-1

F3. [Decisión y parámetros](../decisions/0012-avisos-persistentes-f3.md). Extiende F2 sin cuentas ciudadanas ni proveedor push. Las reglas del índice siguen provisionales; esta implementación no acredita precisión predictiva.

**Extensión vigente F4:** la API devuelve `alerts-2`, conservando la variante del modelo descrita aquí y añadiendo incidentes revisados/retirada. Ver [incidents-v1](incidents-v1.md). PostgreSQL 0006/SQLite 8; actualizar app/API juntas. No convertir campos nulos de un incidente en amenaza, horizonte o color meteorológico.

## Entrada y estados

El motor solo admite para destinatarios reales las cuatro capas de una publicación operativa íntegra, contrato 0.1.3, política `live-hourly-v1`, diseño `damas-operational-design-0.1` y fechas vigentes. El worker lee los objetos publicados con sus hashes mediante `read_layer`; no toma reportes, chat o texto libre como entradas. No evalúa replays como operación.

`publish_bundle` registra `alert_jobs` en la transacción que mueve el puntero de publicación. `evaluate-alerts` recupera esos trabajos; también reconcilia el puntero actual al actualizar una base anterior a F3. La referencia meteorológica debe avanzar: otro run con la misma referencia es `superseded`, no una confirmación adicional. Un trabajo que venció antes de evaluarse queda `expired`, sin avisos retrospectivos. Un fallo de integridad deja el trabajo pendiente con diagnóstico saneado para reintentar.

Estados por modo/amenaza/horizonte/celda de cálculo. Se conserva el nivel bruto del índice y el estado con histéresis por separado. Gris conserva el antecedente del estado para evitar falsas escaladas, reinicia la confirmación de descenso y muestra falta de estimación; no se convierte en verde. Una celda desaparecida pasa a desconocida. El resumen de una suscripción indica nivel bruto máximo sustentado, conteos de celdas y cobertura parcial, nunca un promedio.

## Episodios, destinatarios y plantillas

Un episodio abierto por modo y amenaza agrupa el sector del Damas. Cada evento tiene versión creciente e inmutable. Un descenso y una nueva escalada permanecen vinculados al mismo episodio. Solo tras 24 horas de referencias nuevas con todas sus celdas conocidas en nivel bajo estable se cierra técnicamente el episodio; un gris impide ese cierre. Cerrar el episodio técnico no declara que terminó un peligro real. El siguiente ascenso abre otro episodio.

- 6 h alto: prioritario. 24 h alto: preventivo. 24 h intermedio: preventivo solo con preferencia explícita.
- Un registro por instalación/amenaza/run, con hasta tres zonas agrupadas; prioritario prevalece cuando también cumple preventivo. Las amenazas no se combinan.
- Solo instalaciones no vencidas y suscripciones anteriores o iguales a la referencia. Reemplazar una colección conserva la fecha de zonas que permanecen; una zona nueva tiene su propia fecha. No hay bienvenida ni reenvío de historia.
- Descenso: únicamente destinatarios anteriores de alto del mismo horizonte, con actualizaciones habilitadas, evidencia nueva/persistente y aviso original todavía vigente. Ninguna celda desconocida o todavía alta puede justificar la bajada de esa zona.
- Los escenarios de demostración admitidos en pruebas se mantienen en otro modo y no crean destinatarios públicos ni outbox.

Las plantillas `model-es-1` reciben únicamente amenaza, horizonte, nivel, ámbito territorial y datos calculados. No contienen nombres personales, descripciones de reportes, coordenadas o instrucciones de terceros. Conservan procedencia, cobertura parcial, parámetros provisionales y referencia/vigencia. El borrador del 911 y la redacción externa siguen pendientes de revisión antes de F6.

## API privada

Autenticación, cookie HttpOnly y CSRF reutilizan [F2](installations-v1.md). Las respuestas son `no-store`. El ID de instalación o del evento no autoriza acceso.

| Ruta | Comportamiento |
| --- | --- |
| `GET /api/v1/alerts?limit=20&cursor=evt_…` | Bandeja propia, máximo 50 por página; cursor de un evento propio; orden fecha/ID descendente |
| `GET /api/v1/alerts/active` | Versión autenticada con activos propios; sin identidad conserva la respuesta vacía/deshabilitada anterior, sin datos privados |
| `GET /api/v1/alerts/{event_id}` | Original, hasta 50 versiones autorizadas del episodio y condiciones actuales separadas; 404 para no destinatarios |
| `POST /api/v1/alerts/{event_id}/open` | Apertura opcional, primera fecha del servidor e idempotencia; cookie exige origen y CSRF |

Colección: `schema_version: alerts-1`, `alerts`, `next_cursor`, `current`, `generated_at`, `emission_status: in_app`, `push_enabled: false`, `notice`. Cada aviso contiene `id`, `episode_id`, `version`, `original`, `zones`, `status` y `opened_at`. Estado de consulta: `active`, `expired` o `superseded`; no modifica el original. El detalle no depende del último run del mapa.

`current` describe las suscripciones vigentes de la instalación, no vuelve a geolocalizar nombres. Una zona fuera del motor tiene `unknown`, sin fechas de cálculo y causa `no_current_estimate`. Una publicación vencida conserva sus fechas anteriores y se muestra sin estimación actual. El historial autorizado puede seguir mostrando una zona retirada; la baja completa elimina ese historial personal del servidor.

La API limita autenticación a 120 solicitudes/5 min por dirección mediante F2 y las escrituras a 8192 bytes. La app no manda aperturas automáticamente al consultar: ofrece una acción explícita. Apertura no demuestra lectura o atención. No existe todavía una métrica de entrega al dispositivo.

## Outbox y retención

Evento, destinatarios y outbox se guardan juntos con unicidades. Los workers reclaman con token y lease de 60 s; una reclamación vencida puede recuperarse, y el token anterior deja de autorizar su finalización. Antes de completarla se comprueban de nuevo vigencia, modo, preferencias, zonas y versiones posteriores.

F3 solo implementa `test_only`: `recorded_test` significa registro local del ensayo, nunca envío o aceptación de proveedor. Errores temporales admiten hasta tres intentos con espera creciente; los permanentes quedan `failed`, y `ambiguous` se conserva sin reintento automático. La expiración y la baja impiden el procesamiento. F6 deberá añadir canales/recibos reales sin llamar a este adaptador prueba de entrega ni prometer exactamente una entrega.

Tablas nuevas: `alert_rule_versions`, `alert_jobs`, `alert_states`, `alert_episodes`, `alert_events`, `alert_recipients`, `notification_outbox`, `notification_attempts`, `alert_open_events`. PostgreSQL 0005 habilita RLS y deniega acceso directo a roles cliente; SQLite usa esquema 7. El importador de datasets sigue excluyendo identidades, historial y credenciales; admite declaraciones SQLite 3–7.

Historial/eventos y trabajos terminados: 30 días, con limpieza al evaluar o consultar. Sin tráfico no se promete cron de eliminación física. Revocar instalación elimina destinatarios, outbox, intentos y aperturas por cascada inmediata; los eventos técnicos restantes no llevan nombres o credenciales. Los episodios cerrados sin eventos y antiguos se retiran con la limpieza. Los estados conservan solo la última evaluación por celda.
