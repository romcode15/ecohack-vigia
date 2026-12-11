# Vigía

## Documentación y trabajo del equipo

El equipo utilizará la rama `dev` y encontrará las instrucciones vigentes en la [entrada del equipo](docs/team/START_HERE.md). La propuesta de las secciones siguientes se conservará en futuro; las capacidades implementadas y sus límites se consultarán en el estado actual.

| Consulta | Referencia |
| --- | --- |
| Instalar o actualizar y correr en otra computadora | [Preparación local](docs/team/LOCAL_SETUP.md) |
| Abrir el teléfono con QR o navegador | [Expo Go y web móvil](docs/team/MOBILE_DEMO.md) |
| Saber qué está implementado y qué queda pendiente | [Estado](docs/project/STATUS.md) y [pendientes](docs/project/PENDING.md) |
| Encontrar guías, decisiones, contratos y entregas | [Índice de documentación](docs/README.md) |

**Gestión y moderación local.** El equipo podrá habilitar cuentas de Administrador/Moderador y probar publicaciones controladas siguiendo la [guía del hito](docs/team/MODERATION_LOCAL.md). Antes de iniciar el backend actualizado se aplicará la migración indicada; los reportes reales pendientes permanecerán privados. Gemini quedará listo para configurar posteriormente.

**Datos compartidos del piloto.** El equipo podrá consultar el [dataset y la guía de aportes](data/datasets/pilot/README.md), con fuentes conservadas, resultados por celda y comprobaciones de integridad. Las ejecuciones repetidas se agruparán sin contarlas como observaciones nuevas.

**Entrega de front disponible.** Se podrá recorrer Inicio, Reportar y Mis zonas, con ejemplos identificados en canal interno. El canal público utilizará una API explícita y no recurrirá a demostraciones. Cada integrante seguirá la [guía de canales y aceptación](docs/team/CITIZEN_LOCAL.md) y la [guía de arranque en el celular](docs/team/MOBILE_DEMO.md). La instalación se preparará con los comandos siguientes desde la raíz.

```sh
npm ci
npm --prefix apps/mobile ci
npm run demo
```

La terminal mostrará la dirección que se abrirá en el teléfono conectado a la misma Wi-Fi. Se utilizará Node.js 22.8 o superior. El equipo podrá comenzar a [pulir las pantallas](docs/team/START_HERE.md) a partir de esta entrega.

Para probar mediante Expo Go compatible con **SDK 58**, cada integrante podrá ejecutar desde la raíz, después de instalar las dependencias:

```sh
npm run mobile:sync
npm --prefix apps/mobile run start -- --go --lan --port 8082
```

El equipo podrá utilizar Expo Go en Android o iPhone compatible con SDK 58. En iPhone se instalará desde la App Store y se utilizará la misma cuenta de Expo en el teléfono y en Expo CLI. Los dos comandos se ejecutarán por separado y el QR se abrirá desde la misma Wi-Fi. En PowerShell de Windows se utilizará `npm.cmd`. La prueba de interacción en dispositivos físicos quedará pendiente. [Guía de Expo Go](docs/team/MOBILE_DEMO.md#abrir-con-expo-go)

**Propuesta para EcoHack ESPE 2026 · Territorio y Sostenibilidad**  
**Línea temática · Prevención y Gestión de Riesgos Naturales**  
**Hito 00 · Propuesta y estructura inicial · 8 de diciembre de 2026**

## Contexto y problemática

En el marco de EcoHack ESPE 2026, el equipo desarrollará una solución para abordar los desafíos climáticos asociados al fenómeno de El Niño en Santo Domingo de los Tsáchilas. El trabajo se enfocará en la preparación ante lluvias intensas y en la consulta de incidentes que afecten a las comunidades, las vías y los servicios.

La propuesta atenderá dos necesidades. La primera será disponer de información territorial comprensible sobre las condiciones que podrían favorecer desbordamientos y deslizamientos. La segunda será ubicar los incidentes reportados y conocer su antigüedad, su revisión y su vigencia. El equipo tomará como referencia el seguimiento meteorológico del INAMHI y los informes públicos de gestión de riesgos. [INAMHI](https://servicios.inamhi.gob.ec/fenomeno-el-nino/) · [Secretaría Nacional de Gestión de Riesgos](https://www.gestionderiesgos.gob.ec/)

## Idea y objetivo

Vigía será una aplicación móvil que combinará información del terreno y de la lluvia para estimar condiciones de amenaza y facilitar la gestión de reportes ciudadanos. Su objetivo será ayudar a comunidades y coordinadores a interpretar qué podría ocurrir en una zona y qué incidentes se habrán comunicado en ella.

El aporte preventivo consistirá en transformar un pronóstico meteorológico en una estimación territorial propia. Por ejemplo, para estudiar un tramo del río Damas, el sistema considerará la lluvia prevista sobre el terreno que aportará agua a ese tramo, además de las condiciones del terreno cercano al cauce.

## Alcance territorial

| Componente | Alcance que se desarrollará |
| --- | --- |
| Prevención inicial | Se seleccionará y revisará una cuenca piloto del río Damas, en Alluriquín. Se estimarán condiciones para desbordamientos y para el inicio de deslizamientos superficiales de suelo por lluvia. |
| Gestión de reportes | Se permitirá registrar y consultar incidentes ubicados en toda la provincia de Santo Domingo de los Tsáchilas, con independencia del lugar de residencia del reportante. |
| Ampliación | Se evaluará incorporar otras cuencas de la provincia conforme se comprueben sus datos, su drenaje y los resultados del método. |

La zona con estimación preventiva se mostrará explícitamente. Las áreas con información insuficiente aparecerán en gris, con su causa. Los reportes podrán consultarse también en esos sectores.

## Funciones previstas

- **Mapa preventivo.** Se mostrarán por separado desbordamiento y deslizamiento, con horizontes de 6 y 24 horas, nivel estimado, fecha, fuentes y cobertura.
- **Mapa provincial de reportes.** Se mostrarán incidentes mediante íconos y categorías, con filtros y fichas de detalle. Se distinguirán situaciones como vías cerradas, puentes afectados, desbordamientos y derrumbes.
- **Zonas favoritas y avisos.** Cada persona podrá guardar sectores de interés. Los avisos preventivos se emitirán mediante plantillas cuando los estados cumplan reglas de cambio, vigencia y persistencia.
- **Revisión y vigencia.** Un coordinador podrá revisar evidencia, registrar atención, actualizar un incidente y cerrarlo. La revisión, la atención y la vigencia se conservarán como campos independientes.
- **Consulta asistida.** La aplicación presentará una ficha verificable de la zona seleccionada y podrá incorporar un modelo de lenguaje para explicar sus datos.
- **Escenarios de lluvia.** Se incorporará un simulador para explorar una cantidad hipotética de precipitación sobre una cuenca y un horizonte definidos. El escenario conservará su etiqueta y utilizará el mismo motor de cálculo.

## Datos y fuentes

El equipo organizará conjuntos de datos del terreno, series meteorológicas y registros históricos. Cada entrada conservará su procedencia, fecha de recuperación y versión o huella de integridad cuando corresponda.

| Datos que se usarán | Fuente prevista | Uso |
| --- | --- | --- |
| Alturas del terreno | Copernicus DEM GLO-30 | Se derivarán pendientes, drenaje, áreas aportantes y altura sobre los cauces conectados. |
| Cauces y cartografía de referencia | OpenStreetMap y cartografía local disponible | Se contrastará la ubicación de ríos y quebradas y se revisará la delimitación del piloto. |
| Precipitación reciente estimada y pronóstico | Open-Meteo | Se calcularán acumulados antecedentes de 24 y 72 horas y ventanas futuras de 6 y 24 horas. |
| Mediciones locales | Estaciones del INAMHI u otras instituciones, según acceso y calidad | Se evaluará su incorporación y su utilidad para contrastar la precipitación estimada. |
| Incidentes documentados | Informes de gestión de riesgos, GAD y fuentes contrastables | Se seleccionarán episodios para estudiar el comportamiento histórico del motor. |
| Reportes ciudadanos | Formularios de Vigía | Se conservarán categoría, lugar, fecha de evidencia, recepción y estado de revisión. |

El equipo tratará GLO-30 como un modelo de superficie, cuya resolución limitará la representación de cauces angostos y obras urbanas. Identificará la naturaleza de cada serie meteorológica y revisará las condiciones de uso y atribución de las fuentes. [Copernicus DEM](https://registry.opendata.aws/copernicus-dem/) · [Open-Meteo](https://open-meteo.com/en/docs) · [OpenStreetMap](https://www.openstreetmap.org/copyright)

## Proceso preventivo

1. **Delimitación y terreno.** Se seleccionará una sección del río, se identificará su cuenca aportante y se comprobará la continuidad del drenaje. El territorio de consulta se organizará con hexágonos H3.
2. **Captura meteorológica.** El backend consultará periódicamente las fuentes y guardará sus respuestas. Se propondrá una frecuencia inicial de una hora, que se ajustará a la actualización y a los límites de cada producto.
3. **Correspondencia espacial.** Se medirá qué superficie representará cada celda meteorológica. Se preparará lluvia ponderada por área para los cauces y lluvia local para las laderas.
4. **Cálculo.** Se definirán reglas explicables para combinar terreno y precipitación en un índice de 0 a 100 por amenaza y horizonte. Las escalas y los umbrales se identificarán como provisionales hasta disponer de contraste suficiente.
5. **Publicación.** La API entregará resultados geográficos con su hora, vigencia y cobertura. La aplicación presentará el mapa y las fichas.
6. **Comunicación.** Los cambios de estado podrán generar avisos con plantillas revisadas, agrupamiento y preferencias por usuario.

El cálculo territorial se ejecutará en el servidor. El celular consultará sus resultados. El procesamiento del terreno se conservará para reutilizarlo y la lluvia se actualizará mediante capturas fechadas.

## IA, reportes y revisión humana

El motor preventivo aplicará reglas numéricas documentadas. El modelo de lenguaje podrá explicar las fichas y analizar la coherencia del texto y las imágenes de los reportes. La revisión humana determinará qué evidencia se aceptará y qué incidentes cumplirán las condiciones para un aviso ciudadano.

Los reportes conservarán su propia capa informativa. Para mejorar el método, las discrepancias entre reportes revisados y estimaciones se analizarán posteriormente bajo un protocolo de evaluación. Las notificaciones utilizarán campos calculados y plantillas.

## Comprobación del método

El equipo intentará reconstruir episodios pasados con las entradas que habrían estado disponibles antes de cada evento. Después contrastará los resultados con registros documentados de lugar y fecha.

Se registrarán los criterios de evaluación antes de revisar las coincidencias. Se medirán cobertura, incidentes evaluables, superficie y duración de los niveles elevados y anticipación cuando la evidencia temporal lo permita. También se comparará el motor con una referencia sencilla basada en lluvia. Con evidencia limitada se presentará un estudio de caso y se identificarán los datos pendientes.

## Herramientas previstas

| Área | Herramientas que se emplearán |
| --- | --- |
| Aplicación Android y vista web de desarrollo | React Native, Expo y TypeScript |
| Mapa e intercambio geográfico | Leaflet, OpenStreetMap y GeoJSON |
| Backend | Python y FastAPI |
| Procesamiento territorial | H3, Rasterio, NumPy, PyProj, Shapely y PyFlwDir |
| Persistencia inicial | SQLite, con evaluación posterior de PostgreSQL/PostGIS según las necesidades de despliegue |
| Explicación asistida | API de modelo de lenguaje, con proveedor por definir y respaldo mediante plantillas |
| Colaboración | Git, GitHub y documentación por hitos |

El equipo definirá el alojamiento y las credenciales de servicios durante la fase de despliegue.

## Organización por hitos

| Hito | Entrega prevista |
| --- | --- |
| 00 | Se publicarán la propuesta, el equipo y la estructura inicial. |
| 01 | Se definirán el contrato geográfico, las fuentes y las primeras pruebas de acceso. |
| 02 | Se preparará la base móvil para navegación, mapa y estados de datos. |
| 03 | Se procesarán el terreno y la lluvia de la cuenca piloto con cobertura documentada. |
| 04 | Se implementarán los índices provisionales y su consulta mediante la API. |
| 05 | Se realizará el contraste histórico y se comprobará el ciclo de actualización. |
| 06 | Se integrarán reportes provinciales, coordinación y avisos. |
| 07 | Se completarán escenarios, pruebas en Android y preparación de la demostración. |

Cada entrega incorporará sus decisiones, comandos de reproducción, comprobaciones, limitaciones y tareas siguientes.

## Estructura inicial

El repositorio se organizará de la siguiente manera. Los archivos `.gitkeep` permitirán conservar los directorios iniciales en Git.

```text
.
├── README.md
├── .gitignore
├── apps/
│   ├── api/
│   │   ├── src/vigia_api/
│   │   └── tests/
│   └── mobile/
│       ├── app/
│       ├── src/
│       └── assets/
├── contracts/
├── data/
│   ├── raw/
│   └── processed/
├── docs/
│   ├── project/milestones/
│   ├── decisions/
│   ├── data/
│   └── validation/
├── scripts/
└── tests/
```

## Equipo

| Integrante | Participación |
| --- | --- |
| ROMELYUGCHA | Liderará el equipo y participará en el desarrollo. |
| HENRRY SOSAPANTA | Participará en el desarrollo y la documentación. |
| SEBASTIAN LANCHE | Participará en el desarrollo y la documentación. |
| DIEGO PARRAGA | Participará en el desarrollo y la documentación. |

Las responsabilidades técnicas se distribuirán conforme se organicen los hitos.

## Criterios de uso del prototipo

Vigía comunicará estimaciones de amenaza y su incertidumbre. El equipo explicará que un índice de 0 a 100 representará una escala de condiciones y conservará su distinción respecto a una probabilidad de ocurrencia. La validación determinará qué afirmaciones podrán sostenerse sobre su desempeño.

La herramienta complementará los canales institucionales de información. Ante una emergencia, la aplicación orientará al uso del ECU 911. Los permisos se solicitarán cuando una función los requiera y la vista pública de reportes utilizará una ubicación aproximada para proteger a las personas.
