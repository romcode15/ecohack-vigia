# H10 Evaluation Log

## Identidad de la corrida

- Fecha de registro: 2026-12-09
- Repo: `C:\Users\User\Documents\ecohack-vigia`
- Rama: `feat/h10-validacion-consolidacion`
- Commit: `5b8e2d03703dcd1f8cdf16919d269b2d8cb3754a`
- Base incluida: `61eec24` (H08 merge) + cambios H08 locales en rama fuente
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
- Comparación: `data/evidence/historical-case/20261208T040936711488Z/comparison.json`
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
