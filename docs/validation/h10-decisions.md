# H10 - Registro de decisiones

| ID | Fecha | Decision | Motivo | Evidencia/impacto |
| --- | --- | --- | --- | --- |
| D1 | 2026-12-09 | Mantener alcance preventivo solo en Damas/Alluriqu?n (flood/landslide, 6h/24h) | No hay terreno/?ndices/validaci?n provincial; issue lo exige | README/STATUS/H10 docs alineados; sin expansi?n de cobertura |
| D2 | 2026-12-09 | No declarar validaci?n predictiva | 0 incidentes admisibles para acierto/anticipaci?n; caso ya observado | Se aplica regla de salida honesta |
| D3 | 2026-12-09 | Conservar protocolos v0.1/v1/v2 y crear v1.0 | Trazabilidad; no reescribir decisiones hist?ricas | `docs/validation/protocol-v1.0.md` |
| D4 | 2026-12-09 | No cambiar umbrales/par?metros del ?ndice | Evita sobreajuste cosm?tico; falta base independiente | `index-design.v0.1.json` sin cambios |
| D5 | 2026-12-09 | Aplazar revisi?n humana m?nima | Depende de esquema/permisos H09 y no debe simular coordinaci?n | UI muestra "Sin revisar / atenci?n no registrada"; issue registrado |
| D6 | 2026-12-09 | No ejecutar ciclo real contra servicios externos/H09 | H09 no integrado; evitar dependencia circular/interrupci?n | Se usa evidencia automatizada existente y check local documentado |
| D7 | 2026-12-09 | Mantener reportes ciudadanos fuera del ?ndice preventivo | Riesgo de sesgo/circularidad | Sin cambios en pipeline de ?ndice |
| D8 | 2026-12-09 | Declarar versi?n como piloto exploratorio condicionado | Comunica utilidad t?cnica con l?mites | Cierre H10 condicionado a H08 f?sica + H09 integraci?n/smoke |
