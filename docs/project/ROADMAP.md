# Ruta de implementación por hitos

Este documento conserva la **planificación inicial**. Su numeración y propuestas no describen el orden actual ni qué está implementado: durante el desarrollo H07 quedó como aceptación funcional, H08 como accesibilidad/rendimiento y H09 como persistencia local. Para continuar hoy, usar [STATUS](STATUS.md), [PENDING](PENDING.md) y [la guía local](../team/LOCAL_SETUP.md). Las entregas fechadas de `milestones/` registran el alcance que realmente tuvo cada hito.

Cada hito debe dejar una demostración reproducible, evidencia de comprobación y un traspaso escrito. Un hito puede tener trabajo en paralelo, pero su salida no se da por cumplida por haber escrito código.

| Hito | Trabajo | Criterio de salida |
| --- | --- | --- |
| H01 · Contrato | Estructura GeoJSON, ejemplos y validación; acceso inicial a fuentes | Cuatro combinaciones aceptadas, errores relevantes rechazados y evidencia cruda conservada. Alcance de cada prueba declarado. |
| H02 · Integración móvil | App con ejemplos, contrato compartido y módulos para front | Arranque documentado, revisión de tipos, interacción web y exportación de paquetes comprobadas. Límites de prueba nativa separados. |
| H03 · Territorio piloto | Elegir una cuenca completa, aunque salga de la provincia, y procesar el terreno | Límite y salida revisados, DEM reproducible, cauces contrastados y criterios de gris registrados. Tiempos y equipo de procesamiento anotados. |
| H04 · Motor | Lluvia por celda/ladera y cuenca; índices explicables separados | Un recorrido fuente → cálculo → API → mapa sobre la cuenca piloto, sin mezclar datos sintéticos ni convertir faltantes en cero. |
| H05 · Comprobación histórica | Inventario admisible, ajuste y prueba separados; referencia de lluvia sola | Protocolo registrado antes de ver resultados, métricas con cobertura y costo de avisos, límites explícitos. Sin datos suficientes: estudio de caso documentado. |
| H06 · Gestión y comunicación | Reportes, revisión humana, vigencia, estados de avisos, envío y recibos | Pruebas del ciclo completo, separación real/demo, destinatarios y plantillas. Evidencia en un Android físico para push. |
| H07 · Exploración | Simulador aislado y explicación opcional por IA | Los escenarios no modifican operación ni notifican; las explicaciones no inventan datos ni acciones. |
| H08 · Provincia | Ampliar el proceso ya comprobado | Cobertura medida por amenaza; cuencas incompletas no publicadas como completas; carga y operación observadas. |
| H10 · Validación y consolidación piloto | Congelar alcance/protocolo, revisar inventario, comparar con lluvia sola y registrar robustez/limitaciones. | Protocolo versionado, inventario con exclusiones, comparación reproducible o caso descriptivo justificado, límites visibles y decisión explícita; sin afirmar capacidad predictiva sin base admisible. |

H04A entrega FastAPI, persistencia y capturas meteorológicas. H03A añade la delimitación exploratoria del Damas, drenaje, pendiente y HAND, con revisión local pendiente. [Backend H04A](milestones/H04A-api-and-ingestion.md) · [Terreno H03A](milestones/H03A-terreno-damas.md)

## Tres fases siguientes del motor y del backend

Estas tres fases quedan propuestas para trabajo posterior, sin fechas fijas. La unidad de integración sigue siendo la cuenca piloto de Alluriquín.

| Fase | Trabajo del motor y del backend | Entregable y criterio de cierre |
| --- | --- | --- |
| **1 · Terreno y lluvia con cobertura comprobable** | Partir de la geometría H03A. Contrastar la salida y los tramos con cartografía local. Delimitar los aportes de cada tramo que vaya a publicarse. Identificar las celdas meteorológicas efectivas, deduplicarlas y medir cuánto cubren. Preparar lluvia ponderada por área para cada cuenca aportante y lluvia local para las laderas. Guardar fuente, cuadrícula, naturaleza, hora de recuperación, emisión cuando se conozca y faltantes. | Un juego reproducible de entradas reales para las últimas 24/72 h y próximas 6/24 h, con áreas, pesos y cobertura. La suma de pesos se contrasta con la superficie representada. Un hueco horario anula el acumulado afectado. Si todo el piloto comparte una celda meteorológica, la salida declara esa resolución. Los tramos dudosos quedan identificados. |
| **2 · Primer cálculo explicable por amenaza** | Registrar fórmulas, parámetros y protocolo antes de observar el resultado. Calcular desbordamiento con terreno y lluvia aguas arriba, y deslizamiento superficial con pendiente, curvatura comprobada y lluvia local. Mantener horizontes de 6 y 24 h, niveles fijos y causas de cobertura parcial o gris. Guardar por ejecución las versiones y entradas utilizadas. | Una ejecución manual produce las cuatro combinaciones del contrato GeoJSON. Cada resultado se remonta a sus entradas, reproduce los mismos valores y deja índice nulo cuando faltan insumos esenciales. La API las entrega en el contexto temporal correspondiente. Los parámetros provisionales quedan visibles. |
| **3 · Reproducción histórica y operación del backend** | Reconstruir episodios con entradas disponibles a la hora evaluada, comparar con una referencia de lluvia sola y publicar cobertura, coincidencia, anticipación cuando se pueda medir y área-tiempo en aviso. Separar episodios de ajuste y prueba si el inventario lo permite. Después, programar el ciclo de captura, cálculo y publicación con trazabilidad, validación de vigencia y reintentos. | Entregar una evaluación o un estudio de caso según la evidencia disponible. Una prueba de extremo a extremo demuestra una ejecución normal, una fuente caída, una instantánea vencida y la recuperación sin duplicados ni publicación parcial. La API mantiene separados el historial, los resultados vigentes y la demostración. |

La fase 1 entregó la correspondencia de las 78 zonas con cuatro centros meteorológicos, los pesos de área y las cuatro ventanas temporales. Antes de usarla en el índice quedan pendientes las discrepancias cartográficas documentadas. [Dataset y traspaso H04B](milestones/H04B-lluvia-damas.md) · [Protocolo de evaluación](../validation/protocol-v0.1.md)

## Trabajo que puede avanzar junto al motor

La fase 2 ya cuenta con cuatro reconstrucciones reproducibles y una ruta de lectura por ejecución. La fase 3 entregó un estudio de caso y un ciclo horario exploratorio. Siguen pendientes la evaluación con incidentes admisibles y la verificación en despliegue. [Entrega H04C](milestones/H04C-indices-damas.md) · [Entrega H05](milestones/H05-caso-damas-y-ciclo.md)

- Pantallas, navegación, accesibilidad y estados visuales usando el contrato publicado.
- Contrato de reportes y diseño de sus estados, separado del índice.
- Prueba de una compilación Android de desarrollo y configuración de push. `expo-dev-client` ya está instalado; faltan proyecto, credenciales y dispositivo.
- Revisión de estaciones y fuentes, con un esfuerzo acotado que se definirá por disponibilidad. Si no hay estaciones accesibles y suficientes, la base sigue siendo precipitación estimada y rotulada como tal.

## Cómo cerrar un hito

Actualizar STATUS, completar su registro en `milestones/`, enlazar comandos y evidencia, y dejar una tarea siguiente concreta. Si hay un cambio de decisión, añadir una nota en `docs/decisions/` y actualizar contratos o pruebas afectados. El control de versiones del repositorio deberá conservar esos cambios; esta preparación local no crea por sí sola un commit remoto.
