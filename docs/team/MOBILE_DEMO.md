# Abrir Vigía en el celular

Esta entrega permite recorrer Inicio, Reportar y Mis zonas con ejemplos identificados en canal interno, desde navegador móvil o Expo Go. El canal público tiene configuración y aceptación separadas: [CITIZEN_LOCAL.md](CITIZEN_LOCAL.md). Cada integrante podrá ejecutar su propia copia y guardar zonas en el dispositivo. Computadora y teléfono deberán estar en la misma Wi-Fi, con la terminal abierta.

Para primera instalación, actualización de una base existente y ejecución con datos del motor, seguir [LOCAL_SETUP](LOCAL_SETUP.md). Esta guía se centra en abrir el teléfono y explorar la interfaz; el arranque completo requiere API y worker además de Expo.

## Preparar una copia

Se necesita Git y Node.js 22.8 o superior. Desde una terminal:

En PowerShell de Windows se utilizará `npm.cmd` en lugar de `npm` en los comandos de esta guía.

```sh
git clone --branch dev https://github.com/romcode15/ecohack-vigia.git
cd ecohack-vigia
npm ci
npm --prefix apps/mobile ci
```

Si la copia ya existe, revisar cambios propios y seguir [la actualización desde dev](LOCAL_SETUP.md#5-actualizar-una-copia-existente), incluidas sus migraciones si usa PostgreSQL. No clonar encima ni recrear la base. Las instalaciones se repiten cuando cambie el archivo de bloqueo correspondiente.

## Abrir en el navegador del celular

Desde la raíz, en PowerShell, forzar el canal interno de ejemplos para este recorrido:

```powershell
$env:EXPO_PUBLIC_VIGIA_CHANNEL='interno'
$env:EXPO_PUBLIC_VIGIA_PUBLIC_MODE='false'
npm.cmd run demo
```

Esta orden prepara los ejemplos, genera la versión web y muestra direcciones parecidas a estas:

```text
Computadora: http://localhost:8081
Red Wi-Fi: http://192.168.1.10:8081
```

En el teléfono se abre Chrome o Safari y se escribe la dirección que imprima la computadora. La dirección variará según cada red. Si aparecen varias, se utiliza la IPv4 del adaptador Wi-Fi, que en Windows se puede consultar con `ipconfig`. El teléfono carga la interfaz desde esa computadora. Los índices se leen de los archivos empaquetados en la aplicación. El mapa base de OpenStreetMap utiliza internet.

## Abrir con Expo Go

1. Instalar Expo Go compatible con **Expo SDK 58**, declarado en `apps/mobile/package.json`. Android permite seleccionar versión desde [Expo Go](https://expo.dev/go?sdkVersion=58&platform=android&device=true). En iPhone se usa la [App Store](https://apps.apple.com/us/app/expo-go/id982107779); comprobar compatibilidad y requisitos actuales en la ficha, sin cambiar el SDK del proyecto para resolver una instalación. [Preparación oficial del dispositivo](https://docs.expo.dev/get-started/set-up-your-environment/).
2. Con las dependencias instaladas, ejecutar desde la raíz para explorar sin backend:

```powershell
$env:EXPO_PUBLIC_VIGIA_CHANNEL='interno'
$env:EXPO_PUBLIC_VIGIA_PUBLIC_MODE='false'
$env:EXPO_PUBLIC_VIGIA_DATA_MODE='bundled'
npm.cmd run mobile:sync
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082 --clear
```

3. Mantener la terminal abierta y conectar el celular a la misma Wi-Fi. En Android, abrir Expo Go y escanear el QR de la terminal. En iPhone se utilizará la cámara para abrir el enlace en Expo Go.
4. En este recorrido se usan **Ejemplos incluidos**, con seis celdas sintéticas por combinación. Para probar **Servidor Vigía**, seguir la ruta B y sus tres terminales en [LOCAL_SETUP](LOCAL_SETUP.md), usando `EXPO_PUBLIC_VIGIA_DATA_MODE=api` y la IP LAN explícita. En canal interno se puede revisar esa elección en Mis zonas → Herramientas internas. Las prácticas de reportes van en **Demostración**; las pruebas públicas ficticias usan el entorno aislado de CITIZEN_LOCAL.md.

La opción `--go` seleccionará Expo Go incluso con `expo-dev-client` instalado. El puerto 8082 permitirá conservar la demo web en 8081 si ambas se están probando. Al editar las pantallas se utilizará el servidor de desarrollo para recibir las actualizaciones. [Opciones de Expo CLI](https://docs.expo.dev/more/expo-cli/#launch-target)

En un iPhone físico, Expo CLI y Expo Go deberán utilizar la misma cuenta de Expo. Cada integrante podrá iniciar sesión desde la carpeta `apps/mobile` de su computadora con `npx expo login` y usar esa cuenta en Expo Go. Después volverá a la raíz y ejecutará el bloque del paso 2, una orden por línea. [Preparación del dispositivo](https://docs.expo.dev/get-started/start-developing/)

Las opciones `--go`, `--lan`, `--port` y la cuenta en iPhone se contrastaron con documentación oficial el 10 de diciembre de 2026. Si se cambia SDK/Expo Go, volver a comprobar compatibilidad. Un túnel de Expo permite alcanzar Metro, pero no publica automáticamente la API FastAPI local.

Si Expo Go indica que el SDK es incompatible, se comprobará la versión de la aplicación instalada frente al SDK 58. Si se pierde la conexión, se revisarán la Wi-Fi, la dirección de red y el permiso de Node en la computadora.

**Estado de comprobación.** La compilación web, el bundle Android y el acceso por la red local están verificados. El usuario confirmó la parte visual y los recorridos de reportes, filtros, separación de modos, desconexión, recuperación y regreso de segundo plano en Android e iPhone. [H07 registra la aceptación reportada](../project/milestones/H07-aceptacion-funcional-local.md). H08 añadió controles accesibles de lista de zonas, escape del mapa WebView, mejoras de contraste/tamaño táctil y virtualización del listado; la prueba física con TalkBack, VoiceOver y texto al 200 % sigue pendiente en teléfonos reales. [Registro H08](../project/milestones/H08-accesibilidad-rendimiento.md).

## Recorrido de prueba

1. En **Inicio**, alternar Inundación y Deslizamiento, y ventanas de 6 y 24 horas desde la referencia del cálculo; revisar nivel, fecha, cobertura y naturaleza exploratoria antes del mapa.
2. Tocar hexágonos de distintos colores o usar **Elegir zona en lista** / **Zona anterior** / **Siguiente zona** para revisar sus fichas sin depender del mapa táctil. Un contorno discontinuo indica estimación parcial.
3. Guardar una zona y abrir **Mis zonas**. Renombrarla y volver a Inicio.
4. En **Inicio**, usar las preguntas guiadas y cambiar de zona para comprobar el contexto de las respuestas.
5. En **Reportar** interno, elegir **Demostración** e iniciar Nuevo reporte. Seguir situación → ubicación → descripción/revisión/envío; comprobar recepción, categoría en mapa/listado y exclusión de Reportes reales. En Inicio se informa que la emisión de avisos no está habilitada.

Los ejemplos incluidos y el respaldo demo contienen seis hexágonos sintéticos por combinación. El motor del Damas publica 78 zonas. El encabezado identifica la procedencia y el modo. El reloj del ejemplo permite explorar su instantánea sintética; las capas reales conservan su fecha y vigencia. Por defecto la app consulta **Servidor Vigía**, salvo que se arranque con el modo de ejemplos indicado por `npm run demo`.

El formulario conservará el texto mientras esté montada la pantalla y el historial de consulta se mantendrá durante la sesión de la app. En la versión web, las favoritas se guardarán en el navegador, asociadas a la dirección utilizada. Cambiar de computadora, dirección o navegador podrá mostrar otro almacenamiento. Expo Go utilizará el almacenamiento local de la aplicación.

La recepción, moderación humana y consulta de publicaciones están conectadas a FastAPI. Reportar usa siempre el servidor principal, independientemente del respaldo preventivo. Sin backend no se confirman envíos. Las notificaciones, fotos y simulador quedan para después; Gemini está listo para configuración posterior. El rediseño conserva pendiente su nueva aceptación física, independientemente de las pruebas H07 de la interfaz anterior.

## Cuando se modifiquen las pantallas

Para ver cambios mientras se desarrolla:

```sh
npm run mobile:web
```

Se utilizará la dirección de red del servidor de desarrollo en el puerto que indique Expo. Los ejemplos se sincronizarán antes del arranque. Para revisar una compilación completa, se ejecutará de nuevo `npm run demo`.

Para detener el servidor, se pulsa Ctrl+C. Si el puerto 8081 está ocupado se cerrará primero la terminal que lo esté utilizando. Para volver a servir la última demo compilada:

```sh
npm run demo -- --serve-only
```

## Si el celular no abre la página

- Comprobar que computadora y celular estén en la misma Wi-Fi. Una red de invitados o institucional puede aislar los equipos entre sí.
- Abrir primero `http://localhost:8081` en la computadora.
- Usar la dirección IPv4 de la computadora en el teléfono. `localhost` en el teléfono se refiere al propio teléfono.
- Si Windows muestra una solicitud de acceso para Node, el propietario del equipo deberá revisar el permiso de red privada.
- Si la interfaz abre y el fondo cartográfico no carga, desactivar **Mapa base en línea** en Mapa para seguir explorando los hexágonos.

Esta modalidad prueba la versión web desde un navegador móvil. La instalación y comprobación de un APK y las notificaciones nativas tendrán su propio hito. Expo permite exportar la aplicación web y servirla localmente. [Documentación de Expo](https://docs.expo.dev/guides/publishing-websites/)
