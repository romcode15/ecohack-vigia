# Preparar y ejecutar Vigía en local

Guía vigente al 10 de diciembre de 2026. Comandos desde la raíz del repositorio, en **PowerShell de Windows**. En otra consola se deben adaptar las variables de entorno; `npm.cmd` corresponde a Windows.

**Actualización 0.1.2:** el código vigente requiere PostgreSQL 0007 o SQLite 9; móvil conserva `expo-secure-store` añadido en F2. Respaldar y comprobar recuperación antes de `npm.cmd run api:db:migrate`. Actualizar API/app juntas. La operación del líder no actualiza las bases de los compañeros. [Comprobantes y avisos internos](../contracts/report-receipts-v1.md) documenta el cambio aditivo y la transición cloud; la [guía F4](F4_INCIDENTS_LOCAL.md) conserva su antecedente 0006/SQLite 8.

F1 añade el [recorrido operativo local](F1_OPERATIONAL_LOCAL.md): `api:refresh` publica modo operativo por defecto en PostgreSQL; SQLite requiere `--execution-mode historical_replay`. No añade migraciones posteriores a 0003. La app en modo servidor consulta ahora la publicación operativa, sin promover reconstrucciones antiguas.

## 1. Elegir el recorrido

| Objetivo | Requisitos adicionales | Resultado |
| --- | --- | --- |
| A. Trabajar en pantallas sin backend | Expo Go compatible con SDK 58 | Seis zonas sintéticas por combinación, claramente identificadas; sin envío de reportes. |
| B. Ejecutar la app con motor y reportes | uv, PostgreSQL y conexión a internet | API local, cuatro capas exploratorias de 78 zonas del Damas y reportes provinciales persistidos en esa computadora. |
| Probar el canal público | Completar la preparación y seguir [CITIZEN_LOCAL](CITIZEN_LOCAL.md) | API explícita, sin ejemplos ni respaldo sintético. Pruebas ficticias en entorno aislado. |

Cada integrante usa su propia base y archivos locales. Git comparte código y las fuentes seleccionadas del dataset; no sincroniza reportes privados, cuentas, bases o capturas nuevas automáticamente.

## 2. Preparación común en una copia nueva

Instalar Git y Node.js compatible con `package.json` (mínimo declarado: 22.8). CI usa Node 22; las últimas comprobaciones locales utilizaron Node 24. No ejecutar `npm update` para preparar el proyecto: usar los locks existentes.

```powershell
git clone --branch dev https://github.com/romcode15/ecohack-vigia.git
cd ecohack-vigia
npm.cmd ci
npm.cmd --prefix apps/mobile ci
```

Si ya existe una copia, ir a [Actualizar una copia existente](#5-actualizar-una-copia-existente). No volver a clonar encima de ella.

## 3. Ruta A: front sin backend

En una terminal desde la raíz:

```powershell
$env:EXPO_PUBLIC_VIGIA_CHANNEL='interno'
$env:EXPO_PUBLIC_VIGIA_PUBLIC_MODE='false'
$env:EXPO_PUBLIC_VIGIA_DATA_MODE='bundled'
npm.cmd run mobile:sync
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082 --clear
```

Mantener la terminal abierta, conectar el teléfono a la misma Wi-Fi y escanear el QR. [Instalación de Expo Go y particularidades de iPhone](MOBILE_DEMO.md#abrir-con-expo-go). Para usar solo la web con ejemplos, conservar estas variables y ejecutar `npm.cmd run demo` en lugar de Expo; abre el puerto 8081 y muestra la dirección LAN.

Esta ruta no exige Python, PostgreSQL, Supabase ni Gemini. El mapa usa ejemplos incluidos; el fondo cartográfico puede requerir internet. Para recibir reportes o calcular datos nuevos, usar la ruta B.

## 4. Ruta B: app completa en una copia nueva

### Dependencias del backend

Instalar [uv](https://docs.astral.sh/uv/getting-started/installation/) y PostgreSQL con sus herramientas de consola. PostgreSQL 18 es la versión usada en las comprobaciones locales y CI. El script detecta la instalación de Windows; `VIGIA_PG_BIN` permite indicar otra carpeta `bin`. No copiar `.cache`, `.venv` ni credenciales de otro integrante.

```powershell
npm.cmd run api:setup -- --group geo --group postgres
```

Esto prepara Python 3.13 y las dependencias fijadas por `uv.lock`, incluidos el motor geográfico y el controlador PostgreSQL. Requiere internet la primera vez.

### Base nueva: una sola vez

Solo si esta copia **no tiene** `apps/api/.env.local` ni un cluster local existente:

```powershell
npm.cmd run db:local:init
npm.cmd run api:db:migrate -- --dry-run
npm.cmd run api:db:migrate
npm.cmd run api:status
```

`init` crea y arranca un cluster propio, accesible por localhost, con puerto y contraseña generados. La conexión queda en `apps/api/.env.local`, excluido de Git. No copiar `.env.example` encima de ese archivo: se perdería la conexión. Si ya existe, seguir el procedimiento de actualización, no repetir `init`.

En una base nueva, las migraciones pendientes son `0001`, `0002` y `0003`; después de aplicarlas, `api:status` debe informar `database_schema_version: 3`. Si algo falla tras crear el cluster, conservar sus archivos y revisar su estado; no borrarlos para reintentar.

La configuración de esta ruta usa `VIGIA_RUNTIME_TARGET=local`, `VIGIA_OBJECT_BACKEND=local`, canal `interno` y riesgo `operational`, sus valores predeterminados. Revisar cualquier variable heredada si antes se probó otra configuración. Las claves del backend nunca van en variables `EXPO_PUBLIC_*`.

### Uso diario: tres terminales

Comprobar primero `npm.cmd run db:local:status`. Si el cluster está detenido, ejecutar `npm.cmd run db:local:start`; si está activo, no repetir `start`.

**Terminal 1 — API.** Ajustar `192.168.1.20` a la IPv4 de la computadora que muestra `ipconfig`:

```powershell
$env:VIGIA_DEV_ORIGINS='http://localhost:8081,http://127.0.0.1:8081,http://localhost:8082,http://127.0.0.1:8082,http://192.168.1.20:8081,http://192.168.1.20:8082'
npm.cmd run api:serve -- --host 0.0.0.0 --port 8000
```

En la computadora: `http://127.0.0.1:8000/docs`. Para el teléfono se usa la IP LAN, no `localhost`. El acceso de red privada de Windows debe permitir Python y Node.

**Terminal 2 — worker del motor:**

```powershell
npm.cmd run api:refresh -- --watch
```

Con PostgreSQL, comprueba cada cinco minutos si falta el ciclo de la hora. Captura la meteorología, calcula y publica las cuatro capas; no repite un ciclo publicado. Requiere internet. Los recortes territoriales necesarios están versionados: no hace falta copiar las teselas grandes del equipo del líder para este piloto. La primera compilación de dependencias geográficas puede tardar.

Para ejecutar únicamente un ciclo se utiliza `npm.cmd run api:refresh`, sin `--watch`. Al terminar ese comando no queda una actualización continua activa.

**Terminal 3 — Expo.** Usar la misma IP que en Terminal 1:

```powershell
$env:EXPO_PUBLIC_VIGIA_CHANNEL='interno'
$env:EXPO_PUBLIC_VIGIA_PUBLIC_MODE='false'
$env:EXPO_PUBLIC_VIGIA_DATA_MODE='api'
$env:EXPO_PUBLIC_VIGIA_API_URL='http://192.168.1.20:8000'
npm.cmd run mobile:sync
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082 --clear
```

Escanear el QR con teléfono y computadora en la misma red. Para un navegador de desarrollo, la última orden puede sustituirse por `npm.cmd --prefix apps/mobile run start -- --web --lan --port 8082 --clear`.

El servidor sintético `api:demo -- --port 8001` es **opcional**, solo para el respaldo del canal interno; no es una cuarta terminal obligatoria para ejecutar el motor. El canal público y las API HTTPS no usan ese respaldo. Reportar utiliza siempre el servidor principal, aunque el mapa interno muestre una demo de respaldo.

### Comprobación inicial

1. `/health` debe responder y mostrar esquema 3. `/ready` puede devolver 503 hasta que el worker publique un ciclo vigente; no significa por sí solo que PostgreSQL esté caído.
2. Revisar `/api/v1/pipeline/status` y `/api/v1/pilot/latest-replay`. Tras publicar, `/ready` debe dar 200 y las cuatro capas estar disponibles.
3. En Inicio, comprobar la etiqueta exploratoria, las 78 zonas, amenaza, periodo, fuente y vigencia. No basta con que aparezca un mapa base.
4. Para prácticas, usar reportes de **Demostración**. Los reportes reales nuevos quedan pendientes de moderación y no se publican automáticamente. [Crear el administrador y revisar contenido](MODERATION_LOCAL.md).

## 5. Actualizar una copia existente

Primero detener API y workers anteriores con Ctrl+C. Revisar `git status`; conservar los cambios propios y las capturas locales. No usar `git reset --hard`, `git clean` ni borrar `data/runtime` para actualizar.

```powershell
git status
git switch dev
git pull --ff-only origin dev
npm.cmd ci
npm.cmd --prefix apps/mobile ci
npm.cmd run api:setup -- --group geo --group postgres
```

Si Git detecta cambios o divergencias, resolverlos antes de continuar. Un integrante que trabaje solo en pantallas puede omitir la preparación del backend y usar la ruta A.

Si se usa PostgreSQL, comprobar que esté activo y [respaldar la base y sus objetos](BACKUP_LOCAL.md) antes de aplicar migraciones:

```powershell
npm.cmd run api:db:migrate -- --dry-run
npm.cmd run api:db:migrate
npm.cmd run api:status
```

Sobre una base 0002, la pendiente es `0003`; sobre una base actualizada, la lista queda vacía. La API comprueba el esquema, no lo migra sola. La actualización realizada en la computadora del líder no migra las de sus compañeros. SQLite es una alternativa local, pero no se convierte en PostgreSQL al ejecutar estos comandos: una importación requiere el [procedimiento H09](H09_LOCAL.md#importar-sqlite-sin-perder-su-identidad).

Después arrancar las tres terminales del uso diario y recargar Expo Go. Cambiar variables de Expo exige reiniciar Metro; `--clear` ayuda a evitar configuraciones compiladas anteriores.

## 6. Frecuencias y persistencia

| Proceso | Comportamiento actual |
| --- | --- |
| Worker PostgreSQL con `--watch` | Comprueba cada cinco minutos; genera como máximo una publicación por hora salvo reintentos fallidos. |
| Fuente meteorológica | Se consulta para el nuevo ciclo; una consulta nueva no garantiza que el modelo haya cambiado su pronóstico. |
| Mapa móvil | Consulta cada cinco minutos con la app activa; también al regresar, cambiar selección o pulsar Actualizar. |
| Reportes | Mantienen intervalo independiente de un minuto cuando su pantalla está montada y la app activa. |
| Vigencia preventiva | Una hora desde la referencia; consultar o mantener abierta la app no la prolonga. |

Los horizontes 6/24 h describen el periodo estimado desde la referencia, no la frecuencia de descarga. Los resultados conservan `historical_replay` y parámetros provisionales. No son una predicción de incidentes validada ni avisos oficiales.

Se mantienen localmente `.env.local`, bases, objetos, respaldos y capturas nuevas. Las favoritas se guardan en el dispositivo/navegador. Para compartir fuentes públicas seleccionadas se sigue el [dataset del piloto](../../data/datasets/pilot/README.md); no se sube la base privada.

## 7. Detener y resolver problemas

Detener Expo, el worker y la API con Ctrl+C en sus terminales. Después, si no se necesita la base activa: `npm.cmd run db:local:stop`. Si un servicio fue iniciado en segundo plano, identificar y detener solo su proceso; no cerrar todos los procesos de Node/Python del equipo.

| Síntoma | Revisar |
| --- | --- |
| `uv` no se encuentra | Instalación en PATH, `.cache/uv/uv.exe` de esa computadora o `VIGIA_UV_BIN`. |
| Falta controlador PostgreSQL/Rasterio | Repetir `api:setup -- --group geo --group postgres` con internet. Los comandos diarios usan el lock en modo offline. |
| Faltan migraciones | Base correcta, respaldo y `api:db:migrate -- --dry-run`; no recrear el cluster. |
| No hay estimación vigente | Worker activo, conectividad, estado del pipeline y vencimiento original. |
| La interfaz abre, la API no responde | IP LAN explícita, API en `0.0.0.0`, puerto 8000, firewall y Wi-Fi sin aislamiento. Un túnel de Metro no expone por sí solo la API local. |
| Sigue apareciendo otra configuración | Reiniciar Metro; revisar variables del proceso y `apps/mobile/.env.local`, incluido `EXPO_PUBLIC_VIGIA_PUBLIC_MODE`. |
| Aparecen seis zonas en lugar de 78 | Se están usando ejemplos incluidos o un respaldo demo; comprobar la etiqueta y el modo. |
| Puerto ocupado | Usar la instancia existente o detenerla antes de arrancar otra; no cambiar puertos sin actualizar la URL del cliente. |

## 8. Comprobaciones para desarrollar

```powershell
npm.cmd test
npm.cmd run test:mobile-network
npm.cmd run mobile:typecheck
npm.cmd run validate:evidence
npm.cmd run dataset:check -- --tracked
```

Las pruebas web, físicas, de moderación y de PostgreSQL tienen instrucciones en [CITIZEN_LOCAL](CITIZEN_LOCAL.md) y [H09_LOCAL](H09_LOCAL.md). `VIGIA_TEST_DATABASE_URL` es exclusivamente una base `vigia_test*`, nunca la base habitual. `api:check:h09` usa la base local configurada y crea un reporte de demostración; no ejecutarlo como si fuera una prueba sin escritura. `api:check:citizen` y las pruebas web preparan sus entornos de aceptación aislados.
