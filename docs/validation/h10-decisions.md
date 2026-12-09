# H10 - Registro de decisiones

| ID | Fecha | Decision | Motivo | Evidencia/impacto |
| --- | --- | --- | --- | --- |
| D1 | 2026-12-09 | Mantener alcance preventivo solo en Damas/Alluriquín (flood/landslide, 6h/24h) | No hay terreno/índices/validación provincial; issue lo exige | README/STATUS/H10 docs alineados; sin expansión de cobertura |
| D2 | 2026-12-09 | No declarar validación predictiva | 0 incidentes admisibles para acierto/anticipación; caso ya observado | Se aplica regla de salida honesta |
| D3 | 2026-12-09 | Conservar protocolos v0.1/v1/v2 y crear v1.0 | Trazabilidad; no reescribir decisiones históricas | `docs/validation/protocol-v1.0.md` |
| D4 | 2026-12-09 | No cambiar umbrales/parámetros del índice | Evita sobreajuste cosmético; falta base independiente | `index-design.v0.1.json` sin cambios |
| D5 | 2026-12-09 | Aplazar revisión humana mínima | Depende de esquema/permisos H09 y no debe simular coordinación | UI muestra "Sin revisar / atención no registrada"; issue registrado |
| D6 | 2026-12-09 | No ejecutar ciclo real contra servicios externos/H09 | H09 no integrado; evitar dependencia circular/interrupción | Se usa evidencia automatizada existente y check local documentado |
| D7 | 2026-12-09 | Mantener reportes ciudadanos fuera del índice preventivo | Riesgo de sesgo/circularidad | Sin cambios en pipeline de índice |
| D8 | 2026-12-09 | Declarar versión como piloto exploratorio condicionado | Comunica utilidad técnica con límites | Cierre H10 condicionado a H08 física + H09 integración/smoke |
