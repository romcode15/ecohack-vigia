# F4 · Evidencia humana, atención y vigencia provincial

[Contrato](../../contracts/incidents-v1.md) · [Decisión 0013](../../decisions/0013-incidentes-revisados-f4.md) · [Guía del equipo](../../team/F4_INCIDENTS_LOCAL.md).

## Entrega

- Permiso explícito de evidencia para personal existente y ventana acotada de coordinación, independiente de prevención y moderación del contenido.
- Aceptación de evidencia fechada, renovación con información nueva, atención y vencimiento separados, con UUID de operación/versiones/auditoría.
- Vía totalmente cerrada, puente sin paso y desbordamiento activo, en toda la provincia, sin incorporar reportes al índice del Damas.
- Avisos de gestión en `alerts-2`, originales y estado actual separados; sin horizonte ni color del modelo. Preferencias, margen territorial, resolución y retirada con revalidación de outbox.
- Panel funcional, proyección pública sin notas/referencias privadas, tarjetas en reportes y detalle de bandeja. Retirada redacta información ciudadana y conserva la auditoría privada.
- PostgreSQL 0006/SQLite 8, con migración de historial y trabajos F3 existentes; pruebas reproducibles de API, navegador y cliente; CI ampliado.

## Validación

Regresión completa: **333 pruebas backend aprobadas**, sin omisiones, con geoprocesamiento y PostgreSQL de prueba. Incluye permisos/RLS, idempotencia, concurrencia, renovación, retirada, recuperación y migración desde F3 con datos. También pasaron **87 pruebas generales del front**, **10 de transporte del mapa**, **7 de instalaciones**, **4 de bandeja**, **3 de incidentes**, **10 de canal ciudadano** y **11 recorridos de navegador**. Lint Python y TypeScript finalizaron sin errores. Las pruebas de incidentes utilizan entradas controladas: no demuestran la veracidad de un hecho ni precisión predictiva.

El ensayo de navegador se ejecutó contra FastAPI/PostgreSQL y el front exportado reales, sin simular la API. Recorrió permiso y coordinación, aprobación de contenido, evidencia, bandeja ciudadana, resolución, retirada y baja de instalación. Las notas privadas no se mostraron. [Recibo saneado](F4-local-evidence.json), realizado el 10 de diciembre a las 22:07 de Ecuador (11 de diciembre 03:07 UTC). Los logs con datos de prueba permanecen en `tmp/` y no se publican. Estas comprobaciones locales no sustituyen el resultado del CI remoto de la rama publicada.

## Migración del líder

Se respaldó la base habitual, se restauró y comparó con sus **28 tablas** previas, y se aplicó 0006 conservando los valores existentes. El respaldo tiene **80 462 bytes** y **82 objetos** verificados. Se añadieron siete tablas inicialmente vacías y la relación de episodio con incidente; no se concedieron permisos a personas ni se activó coordinación automáticamente. La copia del líder no actualiza las de los demás.

## Revisión de diseño y límites

Se reutilizan los componentes móviles y la estructura de tres pestañas. El panel mantiene acciones distintas para contenido, evidencia y atención, con nombres accesibles explícitos y reintentos que no afirman éxito sin respuesta. La bandeja identifica procedencia y fechas sin usar colores meteorológicos para gestión. Las tarjetas explican que vencido no es resuelto ni seguro.

Navegación/estados y retroalimentación tienen comprobaciones de navegador. Aceptación física, lectores, ampliación y usabilidad con personas de las pantallas nuevas continúan en F7. No se declaran certificadas por TypeScript o screenshots.

No se configuraron Supabase, Vercel, Gemini, fotos o proveedores push. La outbox conserva `test_only`; la recepción real se comprueba en F6. Plazos y margen son provisionales. No hay fusión automática de reportes ni cron de archivo privado de 90 días. Continúa F5, conservando esos límites explícitos.
