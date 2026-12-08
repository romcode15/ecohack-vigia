# Protocolo inicial de validación v0.1

**Estado:** procedimiento preliminar registrado antes de calcular índices reales.

La planificación se hace por hitos. No se utiliza el 8 de diciembre ni un número de días como criterio de salida.

## Alcance

- Desbordamientos de ríos y quebradas.
- Inicio de deslizamientos superficiales de suelo por lluvia.
- Horizontes de 6 y 24 horas.
- Cuenca inicial pendiente de delimitación, con cobertura provincial como objetivo posterior.

## Lo que ya se hizo

- Se revisaron fuentes públicas para localizar cuencas y episodios candidatos.
- Se consultó precipitación real publicada por Open-Meteo en un punto exploratorio.
- Se generaron valores sintéticos para comprobar el contrato y la interfaz.
- H04A agregó captura meteorológica con persistencia y lectura exploratoria del DEM; no produjo índices ni fijó umbrales a partir de resultados.

**No se calculó ningún índice preventivo real ni se eligieron umbrales mirando esos resultados.**

La exploración de datos meteorológicos se registra. Si se seleccionan episodios a partir de esa exploración, se declarará: la selección no es ciega a todas las entradas.

## Antes de observar resultados del índice

1. Identificar copia, fuente, fecha y versión de los registros.
2. Revisar fenómeno, precisión espacial y temporal y posibles duplicados.
3. Comprobar qué meteorología puede reconstruirse y su disponibilidad histórica.
4. Registrar todos los episodios candidatos y las razones de inclusión o exclusión.
5. Asignar episodios completos a ajuste o prueba, sin repartir registros del mismo episodio entre ambos.
6. Definir coincidencia, tolerancias y métricas antes de evaluar.

Los registros de data/validation/episodes.screening.json son candidatos de revisión, no un inventario de referencia aceptado. Su papel sigue pendiente.

## Ajuste y congelamiento

El ajuste puede utilizar únicamente los episodios asignados a ese fin.

Antes de ejecutar la prueba reservada se fijan:

- Fórmulas y transformaciones.
- Fuente y versión de las entradas.
- Máscara de calidad.
- Umbrales por amenaza y horizonte.
- Histéresis y persistencia.
- Reglas de notificación y preferencias de comparación.
- Referencia sencilla de lluvia.
- Tolerancias espaciales y temporales.
- Métricas y tratamiento de la falta de cobertura.

Se registra la versión o hash y la fecha de cierre. Los cambios posteriores requieren motivo y la identificación de los resultados que dejan de ser independientes.

## Precisión de los registros

- La fecha de publicación no se toma como la de ocurrencia.
- Un lugar administrativo se mantiene como área, no como coordenada exacta.
- La hora de un reporte periodístico no acredita automáticamente la hora de inicio del fenómeno.
- Solo día de ocurrencia implica evaluación diaria, salvo nueva evidencia.
- Tipos genéricos como derrumbe necesitan revisión antes de atribuirlos a falla superficial.
- Las tolerancias se justifican por la incertidumbre de la fuente, no se amplían para conseguir coincidencias.

## Comparación y medidas

Se comparan índice y referencia sencilla usando episodios, entradas disponibles y dominio evaluable comparables. El procedimiento para comparar superficie y duración de avisos se fija de antemano.

Se reportan:

- Coincidencia con incidentes documentados y evaluables.
- Superficie y duración de niveles altos.
- Incidentes y área sin estimación.
- Casos ambiguos y excluidos, con motivo.
- Anticipación compatible con la precisión temporal.
- Avisos sin incidente documentado, sin convertirlos automáticamente en falsas alarmas.
- Cantidad de mensajes por dispositivo bajo las preferencias consideradas.

La falta de reportes no se usa como etiqueta automática de ausencia de desastre.

## Regla de salida

Si solo hay un episodio adecuado, o no es posible mantener una prueba independiente, se realiza un estudio de caso o reconstrucción documentada.

Un parámetro elegido por diseño se identifica como provisional. Un ajuste al mismo episodio se declara como ajuste a ese caso; no se presenta como evaluación independiente.

## Pendientes de cierre

| Elemento | Estado |
| --- | --- |
| Cuenca y punto de salida verificados | Pendiente |
| Inventario y versión definitivos | Pendiente |
| Episodios aceptados | Pendiente |
| Asignación ajuste / prueba | Pendiente |
| Tiempo exacto y área de cada incidente | Según evidencia; revisión pendiente |
| Disponibilidad histórica real de cada entrada | Prueba de acceso inicial hecha; disponibilidad en cada instante pendiente |
| Fórmulas y normalización | Pendiente |
| Máscara, umbrales y reglas de avisos | Pendiente |
| Fecha y hash de congelamiento | Pendiente |

## Registro de cambios

| Fecha | Cambio | Motivo |
| --- | --- | --- |
| 2026-12-06 | Procedimiento inicial y candidatos de revisión | Preparar evaluación antes de producir índices reales |
| 2026-12-06 | Registrar captura del backend y lectura exploratoria de dos teselas DEM | Documentar nuevas entradas sin cambiar episodios, fórmulas o parámetros de evaluación |

Las decisiones de parámetros se añadirán antes de cada ejecución relevante. Este documento sigue abierto y no acredita una preregistración independiente.

**Actualización H04C.** Los apartados anteriores describen la situación inicial. Se registró el diseño provisional antes del primer cálculo territorial. La captura H04B se utilizó para integración y no se asignó a evaluación independiente. Quedan abiertas la calibración y la selección de episodios. [Diseño registrado](../../data/pilot/index-design.v0.1.json) · [Reconstrucción obtenida](../project/milestones/H04C-indices-damas.md)
