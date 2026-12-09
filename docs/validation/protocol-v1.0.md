# Protocolo de validación v1.0 (H10 - consolidación piloto)

Estado: vigente para H10. No reescribe protocolos v0.1/v1/v2; los conserva como historial.

## 1. Objeto

Consolidar una versión piloto exploratoria del Damas con evidencia reproducible y límites explícitos. Este protocolo no autoriza afirmar capacidad predictiva validada.

## 2. Congelamiento previo

- Versión evaluada: commit/entorno registrados en `docs/project/milestones/H10-validacion-consolidacion.md`.
- Alcance: Damas/Alluriquín, flood/landslide, 6h/24h, 78 celdas H3 res. 8 del piloto. Reportes: provincia, capa separada.
- Diseño de índice: `data/pilot/index-design.v0.1.json` (provisional, no calibrado por eventos).
- Caso histórico congelado: `data/validation/damas-case-v2.json` (sha256 en archivo).
- Catálogo de insumos: `data/pilot/reproducible-inputs.json`.
- Comparador: lluvia sola = `100 * max(rain_factor por unidad elegible en hexágono)`, umbrales 35/70, misma máscara.

## 3. Inventario y admisibilidad

Fuentes admisibles: informes/registros institucionales; prensa solo como complemento con identificación de URL, fecha de consulta y precisión. Cada registro debe separar publicación/ocurrencia/revisión.

Un incidente es admisible para acierto espacial/temporal solo si tiene:
- fenómeno dentro de alcance (desbordamiento o deslizamiento superficial por lluvia);
- ubicación con huella/geometría o referencia compatible con celda(s) sin inferencia por topónimo;
- fecha/hora o ventana temporal compatible con horizonte;
- evidencia de fuente identificable;
- no duplicado.

Exclusiones: tipo ambiguo no resuelto, fuera de cuenca/cobertura, sin geometría verificable, sin tiempo mínimo, insumos no reconstruibles.

## 4. Ajuste y prueba

- Separar episodios completos de ajuste y prueba antes de calcular métricas.
- Un episodio ya observado no se reclasifica como prueba independiente.
- H10: no hay conjunto de prueba independiente; el caso Damas queda en rol `descriptive_case_only`.

## 5. Métricas

Reportar siempre: n candidatos, n admisibles, n excluidos, n ambiguos, n fuera de cobertura, celdas evaluables/grises, área-tiempo por nivel (km²·h), motivo de no evaluabilidad.

Solo si hay base suficiente:
- aciertos por incidente admisible y por celda/huella;
- falsas alarmas/omisiones con definición operacional predefinida;
- anticipación cuando exista inicio verificable y disponibilidad de entradas.

Prohibido sin base: precisión/recall/F1/probabilidad de acierto/anticipación operacional.

## 6. Manejo de faltantes e incertidumbre

- Dato faltante/entrada incompleta => gris/no evaluable, nunca cero.
- Ausencia de reporte no implica ausencia de incidente.
- Celda alta sin incidente documentado no se etiqueta automáticamente como falsa alarma.
- Fuente meteorológica = estimación de modelo; hora de recuperación no implica emisión histórica real.

## 7. Regla de salida

Si no hay incidentes/episodios suficientes para prueba independiente: publicar reconstrucción descriptiva, métricas no estimables, parámetros provisionales y límites visibles. No ampliar tolerancias ni inventar eventos.

## 8. Trazabilidad

Cada corrida debe conservar: comandos, commit, entorno, hashes de insumos/manifiestos/salidas, y diferencias respecto de protocolo anterior.
