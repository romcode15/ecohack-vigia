# F3 · Estados, avisos, historial y bandeja

Entrega local del 10 de diciembre de 2026 (Ecuador). [Decisión 0012](../../decisions/0012-avisos-persistentes-f3.md) · [Contrato concreto](../../contracts/alerts-v1.md) · [Guía del equipo](../../team/F3_ALERTS_LOCAL.md).

## Implementado

- Reglas versionadas con histéresis, referencias nuevas, persistencia, pausa, prioridades, descenso y cobertura parcial; plantillas fijas, sin IA.
- Trabajo durable en la transacción de publicación y reconciliación recuperable; integridad/expiración y replays preservados.
- Estados por amenaza/horizonte/celda, episodios, versiones originales inmutables y agrupación de zonas por instalación.
- Bandeja privada paginada, detalle, historial propio y apertura opcional; condiciones actuales separadas y fechas conservadas.
- Cola persistente con reclamación, lease, token, recuperación, revalidación de preferencias/suscripciones/vigencia y adaptador exclusivamente de prueba.
- Migración PostgreSQL 0005/esquema SQLite 7; RLS, cascadas de baja, retención y fecha de suscripción. Los datos personales no entran al dataset público.
- Pantalla desde Mis zonas como ruta de detalle, sin cuarta pestaña; carga, vacío, error, reintento y actualización al volver, sin polling en segundo plano.

## Comprobaciones

| Comprobación | Resultado |
| --- | --- |
| Backend, PostgreSQL y geoprocesamiento | 277 casos comprobados: 275 pasaron en la regresión completa y dos comprobaciones anteriores se corrigieron y aprobaron en el seguimiento |
| Seguimiento dirigido SQLite/PostgreSQL | 4 aprobadas: acceso privado a activos, capacidad de bandeja y registro de migración; incluye los dos casos corregidos |
| Escalada dentro de la pausa ordinaria | 2 aprobadas: prioritario 13 minutos después del preventivo, en ambos motores; incluidas en los 277 casos |
| Dominio móvil | 87 aprobadas |
| Transporte del motor / instalaciones F2 / bandeja F3 | 10 / 7 / 4 aprobadas |
| Canal público | 10 aprobadas |
| Navegador de 390 × 844, incluidos dos recorridos nuevos de bandeja | 11 aprobados |
| TypeScript y lint Python | Sin errores |

Las dos comprobaciones antiguas esperaban la bandeja deshabilitada y un formato de espaciado del registro SQL. Se corrigieron sin omitir pruebas ni modificar las reglas. El seguimiento también comprobó la consulta autenticada de activos. No se declara una nueva corrida completa limpia después de ese seguimiento. El CI incorpora los casos nuevos, pero no se ejecutó un workflow remoto ni se publicó código durante esta entrega.

El repositorio móvil de producción se conectó por HTTP real a FastAPI/PostgreSQL en una base temporal propia: dos zonas agrupadas, original conservado, apertura explícita, consultas sin duplicados, revocación y cancelación de un trabajo ya reclamado. Las entradas de ese ensayo fueron controladas; no constituyen evidencia meteorológica real. Se borraron sus filas privadas y se retiraron la API y base temporal creadas para el ensayo. El vault en memoria de esa prueba no acredita SecureStore físico.

Además se ejecutó **un ciclo real** con Open-Meteo el 10 de diciembre a las **21:11 Ecuador**, run `20261211T021121930915Z`: cuatro capas publicadas, 312 estados evaluados y dos eventos técnicos, sin destinatarios ni trabajos de envío. Reconciliar de nuevo no duplicó evaluaciones. No se dejó el worker continuo. Se contrastaron 12 tablas previas sin cambios y los 66 objetos originales. La aceptación no demuestra precisión predictiva ni mantiene vigente indefinidamente aquel cálculo.

[Recibo saneado de F3](F3-local-evidence.json). Las fechas UTC corresponden al 11 de diciembre; en Ecuador seguía siendo el 10. El navegador versionado usa transporte controlado; el ensayo HTTP y el ciclo real se identifican por separado.

## Migración local

Se respaldó la base habitual y sus 66 objetos. La restauración temporal coincidió con las 19 tablas originales. La aplicación de 0005 conservó los datos previos y añadió nueve tablas inicialmente vacías. El dump tiene 53 771 bytes. El respaldo permanece privado en `data/runtime/backups/`; no se publican bases, filas o credenciales.

La migración del líder no actualiza las copias del equipo. Deben seguir la guía y aplicar 0005 con respaldo.

## Revisión de interfaz

Se reutilizan Screen, Card, Button, Disclosure, Tag y mensajes existentes. La acción principal es «Ver mis avisos»; original y condiciones actuales se agrupan por separado, el color nunca es la única señal y las fechas no se reinterpretan como hora de consulta. Las favoritas conservan sus nombres locales. Se mantiene consentimiento y apertura explícitos, sin permiso del sistema operativo ni urgencia artificial.

El checklist de diseño se acredita por alcance: navegación, carga cognitiva, consistencia, estados y retroalimentación tienen pruebas de navegador; contraste de componentes conserva su base compartida. Lectores, ampliación y superficies en Android/iPhone nuevos, usabilidad con personas y rendimiento físico continúan pendientes en F7. La exportación y TypeScript no los certifican.

## Límites y siguiente fase

Sin proveedor no hay envío ni recepción push acreditados. El borrador de plantilla/911 requiere revisión externa antes de F6. Las bajadas normales con cadencia horaria no producen mensaje cuando el aviso anterior ya venció; se actualizan las condiciones sin extender vigencia. Los umbrales siguen provisionales.

F4 separará publicación de contenido, revisión de evidencia, atención y vigencia para incidentes notificables. No se han añadido fotos, API de IA, servicios cloud o evaluaciones de rutas. Los cambios se mantienen locales hasta una publicación solicitada.
