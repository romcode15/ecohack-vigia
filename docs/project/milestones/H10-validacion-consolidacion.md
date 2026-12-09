# H10 - Validación del motor y consolidación de la versión piloto

- Fecha de registro: 2026-12-09
- Responsable del hito: Henry (`@HenryPaul11`); consolidación final solicitada por el líder.
- Rama de consolidación: `fix/h08-h10-local-acceptance`.
- Base de trabajo: `7a37327`, `dev` con H09 local integrado por PR #29.
- Candidato: se identifica por el commit del PR integrado y el registro físico del equipo.
- PR destino: `dev`.
- Estado: consolidación técnica local; **pendiente de aceptación física antes del cierre**. No valida capacidad predictiva.

## A. Alcance congelado y plan de evaluación

### Qué promete la v1 (piloto exploratorio)

- Estimaciones exploratorias de amenaza para la cuenca piloto Damas/Alluriquín (Santo Domingo de los Tsáchilas): desbordamiento y deslizamiento superficial por lluvia, horizontes 6 h y 24 h.
- Consulta contextual por celda (nivel, índice 0-100, fuentes, fechas, vigencia, cobertura/calidad, causas de gris) sobre la malla H3 r8 del piloto (78 celdas).
- Recepción y consulta provincial de reportes ciudadanos (732 zonas H3 r7, incluida La Concordia), con separación real/demostración y paginación.
- Visibilidad de límites: parámetros provisionales, reconstrucción exploratoria (`historical_replay`), avisos no habilitados, revisión humana pendiente.

### Qué NO promete / no está implementado

- No es aviso oficial, no sustituye canales institucionales (ECU 911/INAMHI/SGR) ni coordina respuesta.
- No estima probabilidad calibrada de ocurrencia; el índice 0-100 es una escala de condiciones.
- No evalúa rutas, seguridad de viaje, caudales, obras hidráulicas, socavación ni deslizamientos profundos.
- No hay emisión/push de avisos, revisión humana operativa, fotos, IA generativa, simulador, entrenamiento automático ni expansión provincial del modelo preventivo.
- H09 local está integrado: PostgreSQL, objetos y dataset. Supabase/HTTPS y automatización remota están aplazados por la decisión 0004; no se declaran probados.
- No se declara compatibilidad CAP ni preparación para operación de emergencias.

### Versiones de protocolo (conservadas)

| Versión | Archivo | Rol | Estado |
| --- | --- | --- | --- |
| v0.1 | `docs/validation/protocol-v0.1.md` | Procedimiento inicial previo a índices reales | Histórico, no reescrito |
| v1 (caso Damas) | `data/validation/damas-case-v1.json` | Caso descriptivo inicial (referencia congelada) | Histórico, conservado |
| v2 (caso Damas) | `data/validation/damas-case-v2.json` | Recaptura reproducible del mismo caso; protocolo congelado por hash | Vigente para reconstrucción descriptiva |
| v1.0 (H10) | `docs/validation/protocol-v1.0.md` | Protocolo de consolidación/validación piloto (este hito) | Vigente para H10 |

### Decisiones fijadas antes de evaluar (H10)

- Inventario usado: `data/validation/episodes.screening.json` (tamizaje, no inventario de referencia aceptado).
- Episodios completos de ajuste/prueba independientes: **no disponibles**. El caso Damas 2025-03-10 ya fue observado en H05/H05B y queda como **caso descriptivo/reconstrucción**, no como prueba independiente.
- Dominio evaluable: 78 celdas H3 r8 del piloto Damas; solo celdas con calidad no gris para la capa/horizonte evaluado.
- Fenómenos cubiertos: crecida/desbordamiento y deslizamiento superficial por lluvia. Caída de rocas, flujos de detritos y otros tipos quedan excluidos.
- Precisión espacial/temporal: sin geometría de huella ni hora de inicio verificada no se calcula acierto por hexágono ni anticipación. Fecha diaria => evaluación diaria; si falta, `no_evaluable`.
- Tolerancias: no se amplían después de ver resultados. No se infiere coordenada desde nombre de localidad.
- Referencia de lluvia sola: `100 * max(rain_factor de unidades elegibles por hexágono)` con los mismos umbrales 35/70 y la misma máscara de elegibilidad (`apps/api/src/vigia_api/historical_case.py`).
- Métricas reportables con evidencia actual: cobertura/área-tiempo por nivel, celdas grises, insumos faltantes, hashes/manifiestos, comparación descriptiva lluvia-sola vs Vigía. 
- Métricas NO estimables con evidencia actual: tasa de aciertos, falsos positivos/negativos, precisión, recall, F1, probabilidad calibrada, anticipación operacional.
- Criterio de exclusión: duplicado, fenómeno fuera de alcance, sin fecha/lugar mínimamente verificable, fuera de cobertura, sin insumos meteorológicos/terreno reconstruibles, o evidencia insuficiente para huella.
- Regla ante falta de datos: aplicar salida honesta (Sección B); no fabricar eventos ni relajar umbrales.

### Registro de cambios de parámetros

| Fecha | Parámetro/artefacto | Cambio | Motivo | Efecto en evaluación |
| --- | --- | --- | --- | --- |
| 2026-12-07 | `data/pilot/index-design.v0.1.json` | Diseño provisional congelado (H04C) | Primer cálculo territorial reproducible | Base de capas piloto; no calibrado con eventos |
| 2026-12-08 | `data/validation/damas-case-v2.json` | Nueva versión de protocolo de caso | Recaptura por pérdida de originales; conserva alcance de una hora | Permite reconstrucción reproducible; no crea prueba independiente |
| 2026-12-08 | `data/pilot/reproducible-inputs.json` | Catálogo de reemplazos completos | Seleccionar capturas con hashes completos | Fija insumos reproducibles; originales faltantes siguen auditados |
| 2026-12-09 | `docs/validation/protocol-v1.0.md` | Consolidación H10 | Cerrar alcance y regla de salida | No cambia índices/umbrales; fija interpretación de piloto |
| 2026-12-09 | Resolución declarada r10 → r8 | Corrección documental | La malla implementada ya era r8 | No cambia geometría, fórmulas, umbrales ni resultados |
| 2026-12-09 | `docs/validation/h10-local-plan.md` | Aceptación integrada antes de ejecutarla | H09 se acepta local; prueba física confirmada por equipo antes del cierre | Tres reconstrucciones secuenciales, sin afirmar monitorización horaria continua |

No se retocaron umbrales para mejorar coincidencias.

## B. Evidencia histórica y evaluación del motor

### Inventario y revisión de candidatos

Fuente de tamizaje: `data/validation/episodes.screening.json` (estado `screening_only_not_reference_inventory`, revisión 2026-12-06). 

| ID | Fecha reportada | Amenaza reportada | Fuente (tipo) | Precisión | Estado evaluación | Razón |
| --- | --- | --- | --- | --- | --- | --- |
| damas-2025-03-10-candidate | 2025-03-10 (día) | river_overflow | Prensa (Primicias) + contraste prensa local | localidad, sin geometría | Incluido solo como caso descriptivo | Dentro del Damas; sin huella/hora de inicio verificable; 0 incidentes admisibles para acierto por hexágono |
| tanty-2025-02-23-candidate | 2025-02-23 (día) | river_overflow | Institucional (EPMAPA-SD, acceso pendiente) | descripción no georreferenciada | Excluido | Fuente no revisada completamente; cuenca/ubicación no confirmada; sin geometría |
| los-libres-2025-03-18-candidate | 2025-03-18 (día, cualitativo) | landslide_unspecified | SGR SitRep (PDF indexado) | localidad, no exacta | Excluido | Tipo no confirmado como deslizamiento superficial; pertenencia a Damas no confirmada; sin hora/extensión |

Números: 3 candidatos revisados, 1 usado como caso descriptivo, 2 excluidos, 0 incidentes admisibles para métricas de acierto/anticipación, 0 episodios independientes de prueba.

### Fuentes del caso descriptivo (revisadas)

- https://www.primicias.ec/sociedad/lluvias-santo-domingo-rio-damas-alluriquin-agua-potable-91496/ (publicación 2025-03-11, consultada en evidencia H05/H05B; evento reportado 2025-03-10).
- https://www.lahora.com.ec/santodomingo/Alluriquin-tres-barrios-en-riesgo-si-el-rio-Damas-se-desborda-20250312-0026.html (contexto local).
- https://radioguayaquil.com.ec/2025/03/12/en-santo-domingo-continua-suspendido-el-servicio-de-agua-potable-por-desbordamiento-del-rio-lelia/ (contexto regional; no usado para ubicar Damas).

La fecha de publicación no se usa como hora de inicio. No se infieren coordenadas desde "Alluriquín"/barrios.

### Disponibilidad de insumos y reconstrucción

- Terreno: corrida `2026-12-07T01-22-56-244358Z` (manifest H03A/H04C), reutilizada.
- Meteorología caso: captura `data/evidence/historical-case/20261209T010946854118Z` (Open-Meteo archive + forecast run 2025-03-09T12:00, referencia 2025-03-10T12:00:00Z). Naturaleza: estimación de modelo/archivo de pronóstico, **no medición in situ**.
- Disponibilidad histórica de esos productos en 2025: **no verificable** desde el repositorio.
- Catálogo reproducible: `data/pilot/reproducible-inputs.json` (recapture-1). Auditoría de originales: `data/evidence/source-availability.json` (4 verificados, 16 faltantes originales; reemplazos completos seleccionados).

### Comparación reproducible (lluvia sola vs Vigía)

Artefactos: `data/evidence/historical-case/20261209T010946854118Z/comparison.json` y corrida reproducible `20261209T011300048329Z`. La nueva ejecución local `20261209T151145025574Z` reprodujo el reporte congelado sin descarga ni cambio de parámetros.

| Capa | Celdas evaluables / grises | Vigía (conteo) | Lluvia sola (conteo) | Área-tiempo Vigía (km²·h) | Área-tiempo lluvia sola (km²·h) | Aciertos | Anticipación |
| --- | ---: | --- | --- | ---: | ---: | --- | --- |
| flood-6h | 43 / 35 | low 43 | low 43 | 19.6605 | 19.6605 | no estimable | no estimable |
| flood-24h | 43 / 35 | low 43 | low 43 | 19.6605 | 19.6605 | no estimable | no estimable |
| landslide-6h | 78 / 0 | low 78 | low 45, moderate 33 | 47.4930 | low 25.8804 + moderate 21.6126 | no estimable | no estimable |
| landslide-24h | 78 / 0 | low 78 | low 78 | 47.4930 | 47.4930 | no estimable | no estimable |

Lectura obligatoria: comparación descriptiva en el mismo dominio/máscara y una hora de validez de diseño. No hubo incidentes admisibles para medir aciertos. La diferencia en landslide-6h muestra que el índice no equivale a lluvia sola (el terreno/moduladores pueden reducir nivel), pero **no** demuestra desempeño predictivo.

### Regla de salida aplicada (datos insuficientes)

Se aplica la regla de salida del issue/protocolo: se entrega reconstrucción histórica descriptiva con métricas no estimables y parámetros provisionales. Esto respalda una versión piloto exploratoria solo con alcance y limitaciones visibles. No equivale a validación predictiva ni habilita mensajes que la afirmen. No se agregaron eventos ficticios ni se ampliaron tolerancias.

## C. Robustez del ciclo y condiciones reales de uso

### Evidencia automatizada existente (controlada)

- `apps/api/tests/test_phase_three.py`: `refresh()` publica una vez por hora UTC, falla con fuente caída (`httpx.ConnectError` simulado), expira latest-replay tras 1h, recupera con nueva corrida, evita duplicado por misma hora, y serializa workers solapados (`BEGIN IMMEDIATE`) dejando una sola publicación.
- `apps/api/tests/test_reports_alerts.py` y `test_api.py`: rechazo de modo real en servidor demo, separación de listados, paginación/cursor, alertas `not_enabled`, snapshots vencidos/inválidos no servidos.
- `scripts/check-local-v1.mjs`: integración HTTP local con DBs temporales aisladas (`tmp/`), reloj de prueba, cuatro capas, fallback demo, segregación real/demostración, avisos explícitamente deshabilitados. No usa pronóstico en vivo ni dispositivo físico.
- Contrato: `validate_risk_cells` rechaza fechas inconsistentes, fuentes futuras, celdas unknown mal formadas; `latest()` exige vigencia < referencia+1h.

### Aceptación local integrada

- Se ejecutaron **tres ciclos secuenciales de reconstrucción** en PostgreSQL local aislado, con capturas reales de referencias 01:00, 03:00 y 14:00 UTC del 9 de diciembre. No son horas contiguas observadas en vivo. Se conservan reloj de reproducción, horas reales de cálculo/publicación, recuperaciones y calidad.
- Evidencia: `data/evidence/local-acceptance/h10-957a8c91ea.json`. Incluye 12 capas, fuente caída controlada, recuperación, duplicados ignorados e indisponibilidad al vencer. La disponibilidad a la referencia histórica sigue sin verificar.
- El caso histórico se reprodujo con el mismo reporte; las nuevas pruebas no crean incidentes admisibles ni métricas de precisión.
- El programador remoto queda aplazado para el despliegue. La prueba física Android/iPhone es requisito vigente antes del cierre, a confirmar por el equipo en el [registro](../../team/H08_H10_PHYSICAL.md).

## D. Claridad de la información y seguimiento

### Integración H08

La consolidación parte de H09 local y corrige H08 conservando el formulario y sus reintentos. No se integran el backend paralelo ni los imports inexistentes de la rama anterior. Ver `docs/project/milestones/H08-accesibilidad-rendimiento.md`.

### Revisión de estados visibles (código actual)

- Mapa: separa amenaza/horizonte, muestra fuente (`RECONSTRUCCIÓN DEL MOTOR` / `RESPALDO — DEMO DEL SERVIDOR` / `EJEMPLOS INCLUIDOS`), reloj de consulta/referencia, vigencia (`Vigente hasta`), parcial, gris con razones (`reasonLabels`), vencida, y parámetros provisionales.
- Avisos: `EMISIÓN DE AVISOS NO HABILITADA`, vacío no implica ausencia de peligro.
- Reportes: separa modo demostración/real, acción ver/listar, estado "Sin revisar", no publica descripción; confirmación solo tras respuesta válida.
- Favoritas/consultar: conservan contexto y aviso de que respuesta anterior no es selección actual.

### Brechas conocidas (no cerradas en H10 por dependencia)

- No hay panel de revisión humana. El listado indica "Sin revisar" y la API responde `review_available:false`.
- La revisión/atención/vigencia humana no se habilita en este piloto local. El esquema y los permisos de recepción de H09 no acreditan atención institucional.
- No se implementó geocodificación inversa automática; se mantienen etiquetas de zona/hexágono y H3 técnico para trazabilidad.

### Decisión sobre seguimiento humano mínimo

**Aplazada explícitamente fuera de esta consolidación local.** Requiere estados separados, permisos y auditoría de evidencia/persona/fecha; no se simula atención institucional. La UI/API conserva `Sin revisar`, `review_available:false` y ausencia de atención/coordinación. H09 local ya está implementado; esta decisión no lo vuelve a abrir.

## E. Versión candidata y aceptación

### Candidato

- Candidato técnico local: commit del PR de `fix/h08-h10-local-acceptance`, registrado al publicar y en la ficha física. Base `7a37327`; H09 local está incluido.
- Aceptación final: **pendiente de confirmación física H08/H10** sobre ese candidato. No se promueve una versión pública en esta entrega.

### Defectos/limitaciones abiertas

| ID | Severidad | Descripción | Estado |
| --- | --- | --- | --- |
| H10-L1 | Alta | No hay episodios admisibles para validar acierto/anticipación | Limitación de evidencia; documentada |
| H10-L2 | Resuelta local | H09 integrado por PR #29: PostgreSQL, objetos y dataset | Nube aplazada, no declarada probada |
| H10-L3 | Alta | Verificación física H08 Android/iPhone pendiente | Bloquea cierre H08 |
| H10-L4 | Media | Sin observación horaria continua ni cron remoto | Tres ciclos de reconstrucción comprobados; monitorización remota aplazada |
| H10-L5 | Media | Sin revisión humana de reportes | Decisión aplazada |
| H10-L6 | Baja | 16 respuestas Open-Meteo originales ausentes (reemplazos auditados) | Documentado; no presentar como recuperadas |

### Guion de demostración reproducible (piloto exploratorio)

1. Preparar entorno Python/Node según `apps/api/README.md` y `docs/team/MOBILE_DEMO.md`.
2. Validar evidencia: `npm.cmd run validate:evidence`.
3. Reproducir caso histórico sin descarga: `npm.cmd run api:case -- --replay data/evidence/historical-case/20261209T010946854118Z` (o carpeta recapturada del catálogo).
4. Levantar API/worker según README; consultar `GET /api/v1/pilot/latest-replay` y las 4 capas `flood/landslide` x `6/24`.
5. En app (Servidor Vigía): revisar zona, amenaza, horizonte, fuente, fechas, vigencia, cobertura parcial/gris.
6. En Reportar (Demostración): crear reporte demo, confirmar recibo, consultar listado y filtro; verificar separación con Real.
7. Simular fallo de conexión/servidor caído: confirmar que no hay confirmación falsa de envío y que el mapa conserva captura previa.
8. Recuperar conexión y recargar; verificar que estados no mezclan modo/zona/amenaza/horizonte.
9. Mostrar Avisos: emisión no habilitada.

Datos de demostración deben estar etiquetados. No mostrar amenaza actual inexistente.

## Comandos ejecutados (H10)

Ver sección final del registro y `docs/validation/h10-evaluation-log.md`.

## Decisión de versión

**Candidato a piloto exploratorio local**, con H09 integrado, correcciones H08 y reconstrucción histórica reproducida. La aceptación física del equipo sigue pendiente antes del cierre, conforme a la elección del líder. Supabase, HTTPS y publicación pública permanecen aplazados. No se afirma capacidad predictiva validada: faltan incidentes admisibles y prueba independiente.
