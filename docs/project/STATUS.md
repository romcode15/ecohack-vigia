# Estado del proyecto · integración local v1

Actualizado el 9 de diciembre de 2026. La app integra FastAPI, el motor exploratorio del Damas y la recepción y consulta de reportes provinciales. **Los puntos 1 y 2, pruebas funcionales y conexión/actualización, están cerrados para la v1 local.** El usuario confirmó los recorridos en Android e iPhone. [Aceptación H07 y alcance de la evidencia](milestones/H07-aceptacion-funcional-local.md) · [Implementación H06](milestones/H06-integracion-local-v1.md).

| Área | Disponible | Límite actual |
| --- | --- | --- |
| Prevención | Cuatro capas del Damas, 78 hexágonos, fuentes, fechas y cobertura | Reconstrucción exploratoria con parámetros provisionales; no avisos operativos |
| Actualización | Worker horario en el backend; consulta móvil cada minuto en primer plano y al regresar | Requiere los servicios locales activos y conexión; conserva la vigencia original ante errores |
| Gestión | Mapa provincial con categorías, listado paginado, selección de zona y envío confirmado | Ubicación aproximada; recepción no equivale a revisión ni atención |
| Datos de prueba | Modo obligatorio por reporte, filtros separados y base demo distinta por defecto | Filas antiguas sin marca quedan sin clasificar y fuera de ambos listados |
| Avisos | La API y la pantalla informan que la emisión no está habilitada | Sin reglas de emisión implementadas ni push |
| Consulta y favoritas | Explicaciones con plantillas y favoritas locales | Sin API de IA; no evalúa rutas ni garantiza seguridad |

Se mantienen 12 respuestas nuevas de Open-Meteo para reproducir el motor y el caso histórico. Los 16 originales anteriores siguen ausentes y su auditoría permanece documentada. [H05B](milestones/H05B-recaptura-reproducible.md) · [Política de datos](../data/repository-data.md).

En H06, la suite geográfica obtuvo 77 pruebas aprobadas. Las comprobaciones de dominio y ciclo de primer plano obtuvieron 52 aprobadas y las de transporte 6, también ejecutadas con Node 22.21.0. TypeScript, Ruff, integridad de evidencia y exportaciones web y Android se comprobaron. La exportación Android genera el bundle; no es un APK instalado. El recorrido HTTP utilizó el repositorio real del front contra FastAPI con bases temporales y reloj de prueba; no certifica operación meteorológica en vivo. H07 añadió dos regresiones de desconexión y recuperación y ejecutó la selección técnica de aceptación descrita a continuación.

La herramienta de revisión visual automática no pudo iniciarse. Posteriormente, el usuario confirmó la visualización y los recorridos de reportes, filtros, separación de modos, desconexión, recuperación y regreso de segundo plano en Android e iPhone. La aceptación física es reportada, sin observación directa del asistente ni modelos o versiones registrados. La comprobación técnica de cierre obtuvo 12 pruebas del cliente y 21 del backend aprobadas. Accesibilidad y rendimiento siguen pendientes.

Supabase, despliegue, APIs de IA, simulador, fotos, revisión humana y notificaciones tienen fases posteriores. La recepción local de reportes no debe presentarse como una plataforma completa de respuesta a emergencias.

El siguiente hito en curso es **H08, accesibilidad y rendimiento**, en la rama `feat/h08-accesibilidad-rendimiento` hacia `dev`. Se implementaron las correcciones de contraste WCAG (`>= 4.5:1` en niveles, categorías y errores), superficies táctiles `>= 48` en controles principales, encabezados/anuncios para lectores, alternativas nativas de selección de zonas en Mapa y Reportar, escape del visor WebView, virtualización con `FlatList`, payloads incrementales de Leaflet y `timeFormatter` cacheado. Las 57 pruebas de dominio/contrato/regresión H08, las 8 de red móvil, TypeScript, el benchmark `scripts/benchmark-h08.mjs` (hasta 1 000 reportes sintéticos) y las exportaciones web y Android se verificaron localmente; la comprobación física con TalkBack, VoiceOver y texto al 200 % en Android e iPhone permanece **pendiente**. [Registro y matriz H08](milestones/H08-accesibilidad-rendimiento.md).

**H10, validaci?n del motor y consolidaci?n de la versi?n piloto** (rama `feat/h10-validacion-consolidacion`, base local con H08): se consolid? el alcance como piloto exploratorio del Damas, se version? el protocolo v1.0 sin reescribir protocolos previos, y se registr? la evaluaci?n con regla de salida honesta: no hay incidentes admisibles para acierto/anticipaci?n, por lo que no se valida capacidad predictiva. La comparaci?n lluvia-sola vs Vig?a y los manifiestos/hashes quedan como evidencia descriptiva reproducible; H09 (persistencia compartida/dataset) y la verificaci?n f?sica H08 siguen pendientes para aceptaci?n final/publicaci?n. [Registro H10](milestones/H10-validacion-consolidacion.md) ? [Protocolo v1.0](../validation/protocol-v1.0.md) ? [Bit?cora](../validation/h10-evaluation-log.md).

- [Preparar el backend y los servicios locales](../../apps/api/README.md).
- [Abrir la app en el celular](../team/MOBILE_DEMO.md).
- [Continuar el front](../team/START_HERE.md).
- [Historial inicial de interfaz H02](milestones/H02-mobile-foundation.md).

## H09 local ? entrega de cierre

Por instrucci?n del l?der, Supabase y HTTPS quedan aplazados. H09 incorpora PostgreSQL local, importaci?n SQLite v3/v4, claves de env?o para reintentos, originales/resultados en objetos por hash, dataset versionado y ciclo publicado desde PostgreSQL. [Decisi?n de alcance](../decisions/0004-h09-cierre-local.md) ? [Continuar y comprobar](../team/H09_LOCAL.md) ? [Dataset](../data/dataset-local.md).

Se comprob? un ciclo nuevo de Open-Meteo y el recorrido HTTP con el repositorio m?vil: cuatro capas, reporte de demostraci?n sin duplicados, persistencia al reiniciar, separaci?n de modos y recuperaci?n. Son clientes HTTP simulados; no certifican aceptaci?n f?sica nueva. El motor mantiene `historical_replay` y par?metros provisionales. H08 y H10 conservan sus pendientes independientes.
