# H10 Evaluation Log

El registro inicial que sigue corresponde al PR #26 y se distingue de la aceptación integrada descrita al final. La corrección r10 → r8 es documental: no cambia parámetros ni resultados.

## Identidad de la corrida inicial

- Fecha de registro: 2026-12-09
- Repo: `ecohack-vigia` (ruta local del autor inicial no usada como identidad de la evidencia).
- Rama: `feat/h10-validacion-consolidacion`
- Commit: `5b8e2d03703dcd1f8cdf16919d269b2d8cb3754a`
- Base inicial declarada: `61eec24` (cierre H07) y cambios H08 locales en la rama fuente. El merge H08 inicial es `bb88b9c`.
- Sistema: Windows (win32)

## Inventario de episodios (tamizaje)

Fuente: `data/validation/episodes.screening.json` (screening_only_not_reference_inventory).

| Episodio | Incluido en evaluación predictiva | Motivo |
| --- | --- | --- |
| damas-2025-03-10-candidate | No (solo caso descriptivo) | Sin geometría/hora inicio verificable; 0 incidentes admisibles para acierto; ya observado previamente |
| tanty-2025-02-23-candidate | No | Fuente incompleta/no revisada; ubicación no georreferenciada; relación con cuenca no confirmada |
| los-libres-2025-03-18-candidate | No | Tipo landslide_unspecified no confirmado; pertenencia a Damas no confirmada; sin geometría/hora exacta |

Conteo: candidatos=3, admisibles para métrica de acierto=0, excluidos=2, ambiguos=1 (contexto Damas), fuera de cobertura confirmada=0.

## Caso descriptivo usado

- Protocolo: `data/validation/damas-case-v2.json` (damas-case-v2)
- Captura: `data/evidence/historical-case/20261209T010946854118Z`
- Corrida preventiva comparada: `data/evidence/preventive/20261209T011300048329Z`
- Comparación del catálogo vigente: `data/evidence/historical-case/20261209T010946854118Z/comparison.json`.
- Referencia temporal: 2025-03-10T12:00:00Z (una hora, diseño H04C)
- Resultado: 0 incidentes admisibles; hits/lead_time/terrain_vs_rain_performance = null/no estimable.

## Comparación lluvia sola (misma máscara)

| Capa | Vigía | Lluvia sola | km²·h (Vigía / lluvia) | Elegibles/grises |
| --- | --- | --- | --- | --- |
| flood-6h | low 43 | low 43 | 19.6605 / 19.6605 | 43/35 |
| flood-24h | low 43 | low 43 | 19.6605 / 19.6605 | 43/35 |
| landslide-6h | low 78 | low 45, moderate 33 | 47.4930 / 47.4930 | 78/0 |
| landslide-24h | low 78 | low 78 | 47.4930 / 47.4930 | 78/0 |

## Métricas no estimables

- Aciertos por hexágono/incidente: no estimable (sin geometría/hora de inicio admisible).
- Anticipación: no estimable.
- Precisión/recall/F1/probabilidad de acierto: no estimable.
- Falsas alarmas automáticas: no estimable (sin inventario completo de ausencia).

## Robustez / ciclo

- Evidencia automatizada previa en código: `test_phase_three.py` cubre publicación horaria, falla de fuente, expiración, recuperación y no duplicación por lock.
- Integración local aislada: `scripts/check-local-v1.mjs` (DB temporal, reloj fijo, sin pronóstico en vivo).
- No se ejecutó ciclo en despliegue real/H09 en esta sesión.

## Comandos ejecutados en esta sesión

| Comando | Resultado | Nota |
| --- | --- | --- |
| `git status --short --branch` | OK | rama H08 con 1 ahead antes de crear H10 |
| `git checkout -b feat/h10-validacion-consolidacion` | OK | rama creada |
| `npm.cmd run validate:evidence` | OK | hashes/estructura de evidencia validados |
| `npm.cmd test` | OK | 57 pass / 0 fail |
| `npm.cmd run test:mobile-network` | OK | 8 pass / 0 fail |
| `npm.cmd run api:test:geo` | OK | 77 pass (1 warning deprecación starlette) |
| `npm.cmd run api:lint` | OK | Ruff pass |
| `npm.cmd run mobile:typecheck` | OK | tsc --noEmit |
| `npm.cmd run mobile:export:web` | OK | export estática web |
| `npm.cmd run mobile:export:android` | OK | bundle Hermes; no APK instalado |
| `npm.cmd run api:check:v1` | NO EJECUTADO | requiere entorno Python/API local y puertos; no corrido en esta sesión por tiempo/entorno |

## Decisión

Piloto exploratorio defendible solo como reconstrucción trazable con límites explícitos. No valida capacidad predictiva.

## Aceptación integrada sobre H09 local · 9 de diciembre

El registro anterior corresponde a la entrega inicial; esta sección añade la comprobación sobre `7a37327` sin atribuirle pruebas que no se habían ejecutado.

- Plan previo: [h10-local-plan.md](h10-local-plan.md), con hash registrado en la [evidencia local](../../data/evidence/local-acceptance/h10-957a8c91ea.json).
- Tres ejecuciones de reconstrucción, referencias UTC 01:00, 03:00 y 14:00 del 9 de diciembre. No son horas contiguas ni monitorización en vivo. Se comprobaron cuatro capas, hashes, calidad, publicación, duplicados, vencimiento, fallo de fuente y recuperación.
- Caso descriptivo reproducido en `20261209T151145025574Z`, contra el reporte congelado. No se cambiaron fórmulas ni umbrales; siguen sin ser estimables precisión y anticipación.
- Ciclo actual H09 con referencia 15:00 UTC y [recorrido HTTP](../../data/evidence/local-integration/h09-2026-12-09T15-22-07-083Z.json), con persistencia y recuperación comprobadas.
- Resultado final: 129 pruebas backend, 63 front/dominio y 9 de red; TypeScript, Ruff, integridad y exportaciones aprobados. Detalle en la [revisión integrada](../project/reviews/2026-12-09-h08-h10-integracion.md).
- Aceptación física: **pendiente del equipo**, incluidos TalkBack, VoiceOver, texto ampliado y carga. H08/H10 no se cierran con los resultados automáticos; H09 conserva su cierre local.
