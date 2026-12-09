# Protocolo de validaci?n v1.0 (H10 - consolidaci?n piloto)

Estado: vigente para H10. No reescribe protocolos v0.1/v1/v2; los conserva como historial.

## 1. Objeto
Consolidar una versi?n piloto exploratoria del Damas con evidencia reproducible y l?mites expl?citos. Este protocolo no autoriza afirmar capacidad predictiva validada.

## 2. Congelamiento previo
- Versi?n evaluada: commit/entorno registrados en `docs/project/milestones/H10-validacion-consolidacion.md`.
- Alcance: Damas/Alluriqu?n, flood/landslide, 6h/24h, malla H3 res. 8 del piloto (78 celdas) y contrato/riesgo seg?n `contracts/` y fixtures. Reportes: provincia, capa separada.
- Dise?o de ?ndice: `data/pilot/index-design.v0.1.json` (provisional, no calibrado por eventos).
- Caso hist?rico congelado: `data/validation/damas-case-v2.json` (sha256 en archivo).
- Cat?logo de insumos: `data/pilot/reproducible-inputs.json`.
- Comparador: lluvia sola = `100 * max(rain_factor por unidad elegible en hex?gono)`, umbrales 35/70, misma m?scara.

## 3. Inventario y admisibilidad
Fuentes admisibles: informes/registros institucionales; prensa solo como complemento con identificaci?n de URL, fecha de consulta y precisi?n. Cada registro debe separar publicaci?n/ocurrencia/revisi?n.

Un incidente es admisible para acierto espacial/temporal solo si tiene: fen?meno dentro de alcance (desbordamiento o deslizamiento superficial por lluvia); ubicaci?n con huella/geometr?a o referencia compatible con celda(s) sin inferencia por top?nimo; fecha/hora o ventana temporal compatible con horizonte; evidencia de fuente identificable; no duplicado.

Exclusiones: tipo ambiguo no resuelto, fuera de cuenca/cobertura, sin geometr?a verificable, sin tiempo m?nimo, insumos no reconstruibles.

## 4. Ajuste y prueba
- Separar episodios completos de ajuste y prueba antes de calcular m?tricas.
- Un episodio ya observado no se reclasifica como prueba independiente.
- H10: no hay conjunto de prueba independiente; el caso Damas queda en rol `descriptive_case_only`.

## 5. M?tricas
Reportar siempre: n candidatos, n admisibles, n excluidos, n ambiguos, n fuera de cobertura, celdas evaluables/grises, ?rea-tiempo por nivel (km??h), motivo de no evaluabilidad.
Solo si hay base suficiente: aciertos por incidente admisible y por celda/huella; falsas alarmas/omisiones con definici?n operacional predefinida; anticipaci?n cuando exista inicio verificable y disponibilidad de entradas.
Prohibido sin base: precisi?n/recall/F1/probabilidad de acierto/anticipaci?n operacional.

## 6. Manejo de faltantes e incertidumbre
- Dato faltante/entrada incompleta => gris/no evaluable, nunca cero.
- Ausencia de reporte no implica ausencia de incidente.
- Celda alta sin incidente documentado no se etiqueta autom?ticamente como falsa alarma.
- Fuente meteorol?gica = estimaci?n de modelo; hora de recuperaci?n no implica emisi?n hist?rica real.

## 7. Regla de salida
Si no hay incidentes/episodios suficientes para prueba independiente: publicar reconstrucci?n descriptiva, m?tricas no estimables, par?metros provisionales y l?mites visibles. No ampliar tolerancias ni inventar eventos.

## 8. Trazabilidad
Cada corrida debe conservar: comandos, commit, entorno, hashes de insumos/manifiestos/salidas, y diferencias respecto de protocolo anterior.
