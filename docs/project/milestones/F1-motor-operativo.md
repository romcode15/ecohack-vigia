# F1 · Motor operativo conectado con API y mapa

Fecha: 10 de diciembre de 2026. Estado: **implementación y aceptación técnica local completadas**. Cambios en la copia de trabajo sobre `dev` posterior a PR #41; no implica integración automática al remoto, despliegue o aceptación física nueva.

## Comportamiento entregado

El worker PostgreSQL captura lluvia real del producto Open-Meteo ECMWF IFS y calcula cuatro capas del sector delimitado del Damas: inundación/deslizamiento × 6/24 h. La ejecución operativa declara lluvia de modelo, emisión desconocida, parámetros provisionales y cobertura por amenaza. No sustituye incidentes oficiales ni incorpora reportes al índice.

El contrato 0.1.3 y la política `live-hourly-v1` exigen captura y cálculo en la misma hora de referencia. Las celdas y publicación operativas vencen al terminar esa hora; recuperar un resultado no prolonga su validez. Las ventanas evaluadas siguen siendo 6/24 h. El diseño operativo separado reutiliza las escalas exploratorias como provisionales, sin afirmar calibración o precisión predictiva.

La API ofrece descriptor actual y capas fijadas por run. El cliente verifica su contexto; una publicación nueva no cambia silenciosamente la capa que ya se solicitó. La ruta actual usa el mismo puntero; una importación histórica no lo reemplaza después de existir operación. `/ready` distingue disponibilidad operativa de vida del proceso y de reconstrucciones recientes.

La cabecera/ficha distinguen estimación operativa e histórica. Permanecen explicación de fuentes, emisión desconocida, parámetros provisionales, cobertura parcial, vigencia y degradación a gris. El mapa conserva su consulta cada cinco minutos. No se introducen nuevas pantallas, permisos o un nuevo cálculo en el teléfono.

## Archivos y compatibilidad

- [Decisión de procedencia](../../decisions/0010-procedencia-operativa-f1.md), [contrato 0.1.3](../../contracts/risk-cells-v0.1.3.md) y [guía del equipo](../../team/F1_OPERATIONAL_LOCAL.md).
- `operational.py`: política de captura; `basin_weather.py`: registro de inicio/producto; `preventive.py`: separación explícita de modos/diseños; `publication.py`: integridad, modo, vigencia, ciclo y puntero.
- `main.py`/`pipeline_status.py`: rutas, capacidades, diagnóstico y disponibilidad; `risk.ts`, repositorio y fichas móviles: contrato/contexto y presentación.
- El paquete worker incluye el nuevo diseño operativo; la API sigue sin necesitar dependencias geográficas para leer resultados.
- Sin migración nueva: se utiliza PostgreSQL 0001–0003. Reconstrucciones, diseño exploratorio y fuentes congeladas permanecen intactos. SQLite conserva herramientas históricas explícitas, no el nuevo publicador operativo.

## Pruebas

| Comprobación | Resultado |
| --- | --- |
| Suite completa backend, PostgreSQL y geoprocesamiento | 190 aprobadas |
| Contratos/dominio/interfaz móvil en Node | 87 aprobadas |
| Transporte del repositorio móvil | 10 aprobadas |
| Separación de canal público e histórico | 10 aprobadas |
| Navegador: navegación, formulario/reintentos, error/recuperación, contexto, vencimiento, alternativa accesible | 7 aprobadas |
| TypeScript, lint Python, evidencia y dataset histórico versionado | Comprobados sin errores |

Las pruebas nuevas cubren emisión desconocida, rechazo de datos sintéticos o etiquetas históricas mezcladas, fechas incoherentes, extensión indebida de vigencia, fuente de lluvia ausente, provisionalidad, cuatro capas, hash alterado, importación histórica sin desplazar operación, rutas separadas, vencimiento y ciclo repetido sin duplicación. Las pruebas previas conservan reclamaciones/concurrencia, fallos de publicación y reconstrucción de valores/máscaras; no se sustituyen por omisiones.

Los ejemplos operativos construidos en tests usan reloj/captura controlados y están identificados como pruebas. Los recorridos de navegador usan transporte interceptado; no certifican teléfonos o cloud. El ajuste final de staging usa un directorio único que hereda permisos, evitando conservar una ACL privada al mover salidas públicas en Windows; se comprueba también con las suites del motor y reconstrucción.

## Ensayo con datos reales

Se ejecutó un ciclo real en una **base nueva de aceptación aislada**, objetos propios y un proceso API temporal, sin modificar la base habitual ni crear reportes. Referencia: **10 dic 2026, 16:00 Ecuador**, captura/cálculo durante esa hora y vencimiento **17:00 Ecuador**. Esto describe aquel ensayo; no declara vigente ahora esa publicación.

Run `20261210T211708070743Z`: cuatro capas, 78 celdas cada una y hashes descargados correctos. El repositorio móvil las aceptó en canal público a través de HTTP real. Una segunda ejecución devolvió `already_published`. El proceso API del ensayo se detuvo al terminar; no quedó un worker continuo.

[Recibo saneado del ensayo](F1-live-http-evidence.json). Los originales y objetos de esa ejecución permanecen locales. No se incorporaron automáticamente al catálogo público de reconstrucciones, cuyo alcance se conserva. Los runs operativos se guardan en la base donde se ejecute el worker y se pueden seleccionar mediante la exportación PostgreSQL por `execution-mode`; no se publican reportes privados en Git.

## Continuar

En una copia actualizada, iniciar PostgreSQL, `api:refresh`, API y móvil según la guía F1. Para verificar sin escribir reportes: `npm.cmd run api:check:f1 -- --api-url http://127.0.0.1:8000`. No cambiar fechas ni reutilizar un archivo histórico como operativo para superar el chequeo.

Siguiente fase: **F2, instalaciones y suscripciones consentidas**. F3/F4 implementarán avisos y vigencia de incidentes; F5/F6 los proveedores y push. F7 conserva la aceptación del candidato en dispositivos físicos. Ninguna de esas fases se cierra con este resultado local.
