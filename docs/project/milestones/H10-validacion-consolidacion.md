# H10 - Validaci?n del motor y consolidaci?n de la versi?n piloto

- Fecha de registro: 2026-12-09
- Responsable: por asignar (registro preparado en rama de trabajo)
- Rama: `feat/h10-validacion-consolidacion`
- Base de trabajo: `feat/h08-accesibilidad-rendimiento` (incluye H08 local; H09 no integrado en este repo)
- Commit evaluado: `5b8e2d03703dcd1f8cdf16919d269b2d8cb3754a`
- PR destino: `dev` (no creado en esta sesi?n)
- Estado: consolidaci?n documental/t?cnica de piloto exploratorio; **no valida capacidad predictiva**

## A. Alcance congelado y plan de evaluaci?n

### Qu? promete la v1 (piloto exploratorio)
- Estimaciones exploratorias de amenaza para la cuenca piloto Damas/Alluriqu?n (Santo Domingo de los Ts?chilas): desbordamiento y deslizamiento superficial por lluvia, horizontes 6 h y 24 h.
- Consulta contextual por celda (nivel, ?ndice 0-100, fuentes, fechas, vigencia, cobertura/calidad, causas de gris) sobre la malla H3 res. 8 del piloto (78 celdas).
- Recepci?n y consulta provincial de reportes ciudadanos (732 zonas H3 r7, incluida La Concordia), con separaci?n real/demostraci?n y paginaci?n.
- Visibilidad de l?mites: par?metros provisionales, reconstrucci?n exploratoria (`historical_replay`), avisos no habilitados, revisi?n humana pendiente.

### Qu? NO promete / no est? implementado
- No es aviso oficial, no sustituye canales institucionales (ECU 911/INAMHI/SGR) ni coordina respuesta.
- No estima probabilidad calibrada de ocurrencia; el ?ndice 0-100 es una escala de condiciones.
- No eval?a rutas, seguridad de viaje, caudales, obras hidr?ulicas, socavaci?n ni deslizamientos profundos.
- No hay emisi?n/push de avisos, revisi?n humana operativa, fotos, IA generativa, simulador, entrenamiento autom?tico ni expansi?n provincial del modelo preventivo.
- No hay persistencia compartida Supabase/H09 integrada en este ?rbol; la publicaci?n/aceptaci?n final depende de integrar H08+H09.
- No se declara compatibilidad CAP ni preparaci?n para operaci?n de emergencias.

### Versiones de protocolo (conservadas)
| Versi?n | Archivo | Rol | Estado |
| --- | --- | --- | --- |
| v0.1 | `docs/validation/protocol-v0.1.md` | Procedimiento inicial previo a ?ndices reales | Hist?rico, no reescrito |
| v1 (caso Damas) | `data/validation/damas-case-v1.json` | Caso descriptivo inicial (referencia congelada) | Hist?rico, conservado |
| v2 (caso Damas) | `data/validation/damas-case-v2.json` | Recaptura reproducible del mismo caso; protocolo congelado por hash | Vigente para reconstrucci?n descriptiva |
| v1.0 (H10) | `docs/validation/protocol-v1.0.md` | Protocolo de consolidaci?n/validaci?n piloto (este hito) | Vigente para H10 |

### Decisiones fijadas antes de evaluar (H10)
- Inventario usado: `data/validation/episodes.screening.json` (tamizaje, no inventario de referencia aceptado).
- Episodios completos de ajuste/prueba independientes: **no disponibles**. El caso Damas 2025-03-10 ya fue observado en H05/H05B y queda como **caso descriptivo/reconstrucci?n**, no como prueba independiente.
- Dominio evaluable: 78 celdas H3 res. 8 del piloto Damas; solo celdas con calidad no gris para la capa/horizonte evaluado.
- Fen?menos cubiertos: crecida/desbordamiento y deslizamiento superficial por lluvia. Ca?da de rocas, flujos de detritos y otros tipos quedan excluidos.
- Precisi?n espacial/temporal: sin geometr?a de huella ni hora de inicio verificada no se calcula acierto por hex?gono ni anticipaci?n. Fecha diaria => evaluaci?n diaria; si falta, `no_evaluable`.
- Tolerancias: no se ampl?an despu?s de ver resultados. No se infiere coordenada desde nombre de localidad.
- Referencia de lluvia sola: `100 * max(rain_factor de unidades elegibles por hex?gono)` con los mismos umbrales 35/70 y la misma m?scara de elegibilidad (`apps/api/src/vigia_api/historical_case.py`).
- M?tricas reportables con evidencia actual: cobertura/?rea-tiempo por nivel, celdas grises, insumos faltantes, hashes/manifiestos, comparaci?n descriptiva lluvia-sola vs Vig?a.
- M?tricas NO estimables con evidencia actual: tasa de aciertos, falsos positivos/negativos, precisi?n, recall, F1, probabilidad calibrada, anticipaci?n operacional.
- Criterio de exclusi?n: duplicado, fen?meno fuera de alcance, sin fecha/lugar m?nimamente verificable, fuera de cobertura, sin insumos meteorol?gicos/terreno reconstruibles, o evidencia insuficiente para huella.
- Regla ante falta de datos: aplicar salida honesta (Secci?n B); no fabricar eventos ni relajar umbrales.

### Registro de cambios de par?metros
| Fecha | Par?metro/artefacto | Cambio | Motivo | Efecto en evaluaci?n |
| --- | --- | --- | --- | --- |
| 2026-12-07 | `data/pilot/index-design.v0.1.json` | Dise?o provisional congelado (H04C) | Primer c?lculo territorial reproducible | Base de capas piloto; no calibrado con eventos |
| 2026-12-08 | `data/validation/damas-case-v2.json` | Nueva versi?n de protocolo de caso | Recaptura por p?rdida de originales; conserva alcance de una hora | Permite reconstrucci?n reproducible; no crea prueba independiente |
| 2026-12-08 | `data/pilot/reproducible-inputs.json` | Cat?logo de reemplazos completos | Seleccionar capturas con hashes completos | Fija insumos reproducibles; originales faltantes siguen auditados |
| 2026-12-09 | `docs/validation/protocol-v1.0.md` | Consolidaci?n H10 | Cerrar alcance y regla de salida | No cambia ?ndices/umbrales; fija interpretaci?n de piloto |

No se retocaron umbrales para mejorar coincidencias.

## B. Evidencia hist?rica y evaluaci?n del motor

### Inventario y revisi?n de candidatos
Fuente de tamizaje: `data/validation/episodes.screening.json` (estado `screening_only_not_reference_inventory`, revisi?n 2026-12-06).

| ID | Fecha reportada | Amenaza reportada | Fuente (tipo) | Precisi?n | Estado evaluaci?n | Raz?n |
| --- | --- | --- | --- | --- | --- | --- |
| damas-2025-03-10-candidate | 2025-03-10 (d?a) | river_overflow | Prensa (Primicias) + contraste prensa local | localidad, sin geometr?a | Incluido solo como caso descriptivo | Dentro del Damas; sin huella/hora de inicio verificable; 0 incidentes admisibles para acierto por hex?gono |
| tanty-2025-02-23-candidate | 2025-02-23 (d?a) | river_overflow | Institucional (EPMAPA-SD, acceso pendiente) | descripci?n no georreferenciada | Excluido | Fuente no revisada completamente; cuenca/ubicaci?n no confirmada; sin geometr?a |
| los-libres-2025-03-18-candidate | 2025-03-18 (d?a, cualitativo) | landslide_unspecified | SGR SitRep (PDF indexado) | localidad, no exacta | Excluido | Tipo no confirmado como deslizamiento superficial; pertenencia a Damas no confirmada; sin hora/extensi?n |

N?meros: 3 candidatos revisados, 1 usado como caso descriptivo, 2 excluidos, 0 incidentes admisibles para m?tricas de acierto/anticipaci?n, 0 episodios independientes de prueba.

### Fuentes del caso descriptivo (revisadas)
- https://www.primicias.ec/sociedad/lluvias-santo-domingo-rio-damas-alluriquin-agua-potable-91496/ (publicaci?n 2025-03-11, consultada en evidencia H05/H05B; evento reportado 2025-03-10).
- https://www.lahora.com.ec/santodomingo/Alluriquin-tres-barrios-en-riesgo-si-el-rio-Damas-se-desborda-20250312-0026.html (contexto local).
- https://radioguayaquil.com.ec/2025/03/12/en-santo-domingo-continua-suspendido-el-servicio-de-agua-potable-por-desbordamiento-del-rio-lelia/ (contexto regional; no usado para ubicar Damas).

La fecha de publicaci?n no se usa como hora de inicio. No se infieren coordenadas desde "Alluriqu?n"/barrios.

### Disponibilidad de insumos y reconstrucci?n
- Terreno: corrida `2026-12-07T01-22-56-244358Z` (manifest H03A/H04C), reutilizada.
- Meteorolog?a caso: captura `data/evidence/historical-case/20261209T010946854118Z` (Open-Meteo archive + forecast run 2025-03-09T12:00, referencia 2025-03-10T12:00:00Z). Naturaleza: estimaci?n de modelo/archivo de pron?stico, **no medici?n in situ**.
- Disponibilidad hist?rica de esos productos en 2025: **no verificable** desde el repositorio.
- Cat?logo reproducible: `data/pilot/reproducible-inputs.json` (recapture-1). Auditor?a de originales: `data/evidence/source-availability.json` (4 verificados, 16 faltantes originales; reemplazos completos seleccionados).

### Comparaci?n reproducible (lluvia sola vs Vig?a)
Artefactos: `data/evidence/historical-case/20261208T040936711488Z/comparison.json` y corrida reproducible `20261209T011300048329Z`.

| Capa | Celdas evaluables / grises | Vig?a (conteo) | Lluvia sola (conteo) | ?rea-tiempo Vig?a (km??h) | ?rea-tiempo lluvia sola (km??h) | Aciertos | Anticipaci?n |
| --- | ---: | --- | --- | ---: | ---: | --- | --- |
| flood-6h | 43 / 35 | low 43 | low 43 | 19.6605 | 19.6605 | no estimable | no estimable |
| flood-24h | 43 / 35 | low 43 | low 43 | 19.6605 | 19.6605 | no estimable | no estimable |
| landslide-6h | 78 / 0 | low 78 | low 45, moderate 33 | 47.4930 | low 25.8804 + moderate 21.6126 | no estimable | no estimable |
| landslide-24h | 78 / 0 | low 78 | low 78 | 47.4930 | 47.4930 | no estimable | no estimable |

Lectura obligatoria: comparaci?n descriptiva en el mismo dominio/m?scara y una hora de validez de dise?o. No hubo incidentes admisibles para medir aciertos. La diferencia en landslide-6h muestra que el ?ndice no equivale a lluvia sola (el terreno/moduladores pueden reducir nivel), pero **no** demuestra desempe?o predictivo.

### Regla de salida aplicada (datos insuficientes)
Se aplica la regla de salida del issue/protocolo: se entrega reconstrucci?n hist?rica descriptiva con m?tricas no estimables y par?metros provisionales. Esto respalda una versi?n piloto exploratoria solo con alcance y limitaciones visibles. No equivale a validaci?n predictiva ni habilita mensajes que la afirmen. No se agregaron eventos ficticios ni se ampliaron tolerancias.

## C. Robustez del ciclo y condiciones reales de uso

### Evidencia automatizada existente (controlada)
- `apps/api/tests/test_phase_three.py`: `refresh()` publica una vez por hora UTC, falla con fuente ca?da (`httpx.ConnectError` simulado), expira latest-replay tras 1h, recupera con nueva corrida, evita duplicado por misma hora, y serializa workers solapados (`BEGIN IMMEDIATE`) dejando una sola publicaci?n.
- `apps/api/tests/test_reports_alerts.py` y `test_api.py`: rechazo de modo real en servidor demo, separaci?n de listados, paginaci?n/cursor, alertas `not_enabled`, snapshots vencidos/inv?lidos no servidos.
- `scripts/check-local-v1.mjs`: integraci?n HTTP local con DBs temporales aisladas (`tmp/`), reloj de prueba, cuatro capas, fallback demo, segregaci?n real/demostraci?n, avisos expl?citamente deshabilitados. No usa pron?stico en vivo ni dispositivo f?sico.
- Contrato: `validate_risk_cells` rechaza fechas inconsistentes, fuentes futuras, celdas unknown mal formadas; `latest()` exige vigencia < referencia+1h.

### No ejecutado en esta sesi?n / l?mite
- No se ejecutaron 3 ciclos consecutivos contra servicios externos reales (Open-Meteo/API desplegada) porque H09/despliegue no est? integrado y no se deben interrumpir servicios ajenos.
- La verificaci?n de programador/cron en entorno de despliegue queda pendiente de H09/operaci?n.
- La prueba E2E f?sica Android/iPhone de H08 sigue pendiente (ver H08).

## D. Claridad de la informaci?n y seguimiento

### Integraci?n H08
La rama incluye H08 (commit `0a06b6b`). No se removieron funciones H07. Ver `docs/project/milestones/H08-accesibilidad-rendimiento.md`.

### Revisi?n de estados visibles (c?digo actual)
- Mapa: separa amenaza/horizonte, muestra fuente (`RECONSTRUCCI?N DEL MOTOR` / `RESPALDO ? DEMO DEL SERVIDOR` / `EJEMPLOS INCLUIDOS`), reloj de consulta/referencia, vigencia (`Vigente hasta`), parcial, gris con razones (`reasonLabels`), vencida, y par?metros provisionales.
- Avisos: `EMISI?N DE AVISOS NO HABILITADA`, vac?o no implica ausencia de peligro.
- Reportes: separa modo demostraci?n/real, acci?n ver/listar, estado "Sin revisar", no publica descripci?n; confirmaci?n solo tras respuesta v?lida.
- Favoritas/consultar: conservan contexto y aviso de que respuesta anterior no es selecci?n actual.

### Brechas conocidas (no cerradas en H10 por dependencia)
- No hay panel de revisi?n humana. El listado indica "Sin revisar" y la API responde `review_available:false`.
- No se agregaron campos de revisi?n/atenci?n/vigencia de reportes en backend (dependen de esquema/permiso H09).
- No se implement? geocodificaci?n inversa autom?tica; se mantienen etiquetas de zona/hex?gono y H3 t?cnico para trazabilidad.

### Decisi?n sobre seguimiento humano m?nimo
**Aplazada para coordinaci?n con H09.** Motivo: requiere esquema de estados separados (recibido/revisado/atenci?n/vigencia), permisos, auditor?a de qui?n/cu?ndo/evidencia/motivo y no debe simular atenci?n institucional. Mientras tanto la UI/API mantiene visible `Sin revisar`/`review_available:false` y ausencia de atenci?n/coordinaci?n.

## E. Versi?n candidata y aceptaci?n

### Candidato
- Commit candidato para esta consolidaci?n documental: `5b8e2d03703dcd1f8cdf16919d269b2d8cb3754a` (rama `feat/h10-validacion-consolidacion`).
- Candidato publicable: **no fijado** hasta integrar H09 y completar aceptaci?n f?sica H08 + smoke de despliegue.

### Defectos/limitaciones abiertas
| ID | Severidad | Descripci?n | Estado |
| --- | --- | --- | --- |
| H10-L1 | Alta | No hay episodios admisibles para validar acierto/anticipaci?n | Limitaci?n de evidencia; documentada |
| H10-L2 | Alta | H09 no integrado (persistencia compartida/dataset/adaptador) | Bloquea aceptaci?n final/publicaci?n |
| H10-L3 | Alta | Verificaci?n f?sica H08 Android/iPhone pendiente | Bloquea cierre H08 |
| H10-L4 | Media | Ciclo horario no observado en despliegue real | Pendiente H09/operaci?n |
| H10-L5 | Media | Sin revisi?n humana de reportes | Decisi?n aplazada |
| H10-L6 | Baja | 16 respuestas Open-Meteo originales ausentes (reemplazos auditados) | Documentado; no presentar como recuperadas |
| H10-L7 | Media | Mapa conservaba propiedades antiguas cuando cambiaban atributos con mismos IDs | Corregido en `map-document.ts` (refresh de features) |

### Guion de demostraci?n reproducible (piloto exploratorio)
1. Preparar entorno Python/Node seg?n `apps/api/README.md` y `docs/team/MOBILE_DEMO.md`.
2. Validar evidencia: `npm.cmd run validate:evidence`.
3. Reproducir caso hist?rico sin descarga: `npm.cmd run api:case -- --replay data/evidence/historical-case/20261209T010946854118Z` (o carpeta recapturada del cat?logo).
4. Levantar API/worker seg?n README; consultar `GET /api/v1/pilot/latest-replay` y las 4 capas `flood/landslide` x `6/24`.
5. En app (Servidor Vig?a): revisar zona, amenaza, horizonte, fuente, fechas, vigencia, cobertura parcial/gris.
6. En Reportar (Demostraci?n): crear reporte demo, confirmar recibo, consultar listado y filtro; verificar separaci?n con Real.
7. Simular fallo de conexi?n/servidor ca?do: confirmar que no hay confirmaci?n falsa de env?o y que el mapa conserva captura previa.
8. Recuperar conexi?n y recargar; verificar que estados no mezclan modo/zona/amenaza/horizonte.
9. Mostrar Avisos: emisi?n no habilitada.

Datos de demostraci?n deben estar etiquetados. No mostrar amenaza actual inexistente.

## Comandos ejecutados (H10)
Ver `docs/validation/h10-evaluation-log.md`.

## Decisi?n de versi?n
**Aceptable como piloto exploratorio t?cnico-documental**, condicionado a: (a) integraci?n H08+H09, (b) aceptaci?n f?sica H08, (c) smoke de despliegue/ciclo H09, (d) mantener mensajes sin afirmaci?n predictiva. **No aceptable como validaci?n de capacidad predictiva** por falta de incidentes admisibles y prueba independiente.
