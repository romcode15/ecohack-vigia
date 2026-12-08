# Abrir Vigía en el celular

Esta entrega permite explorar las cinco pantallas con ejemplos incluidos. Cada integrante podrá ejecutar su propia copia y guardar favoritas en el navegador de su celular. La computadora y el teléfono deberán estar en la misma Wi-Fi y la terminal deberá permanecer abierta durante la prueba.

## Preparar una copia

Se necesita Git y Node.js 22.8 o superior. Desde una terminal:

En PowerShell de Windows se utilizará `npm.cmd` en lugar de `npm` en los comandos de esta guía.

```sh
git clone https://github.com/romcode15/ecohack-vigia.git
cd ecohack-vigia
npm ci
npm --prefix apps/mobile ci
npm run demo
```

Si la copia ya existe, primero se incorporan los cambios con `git pull`. Las instalaciones se repiten cuando cambie el archivo de bloqueo correspondiente.

La última orden prepara los ejemplos, genera la versión web y muestra direcciones parecidas a estas:

```text
Computadora: http://localhost:8081
Red Wi-Fi: http://192.168.1.10:8081
```

En el teléfono se abre Chrome o Safari y se escribe la dirección que imprima la computadora. La dirección variará según cada red. Si aparecen varias, se utiliza la IPv4 del adaptador Wi-Fi, que en Windows se puede consultar con `ipconfig`. El teléfono carga la interfaz desde esa computadora. Los índices se leen de los archivos empaquetados en la aplicación. El mapa base de OpenStreetMap utiliza internet.

## Recorrido de prueba

1. En **Mapa**, alternar Inundación y Deslizamiento, y ventanas de 6 y 24 horas.
2. Tocar hexágonos de distintos colores y revisar sus fichas. Un contorno discontinuo indica estimación parcial.
3. Guardar una zona y abrir **Favoritas**. Renombrarla y volver al mapa.
4. En **Consultar**, usar las dos preguntas guiadas y cambiar de zona para comprobar el contexto de las respuestas.
5. Abrir **Reportar** para probar los campos y **Avisos** para revisar la pantalla preparada.

El mapa contiene seis hexágonos sintéticos por combinación. El reloj del ejemplo permite explorar los colores de esa instantánea. En Favoritas se puede elegir la hora actual y observar el vencimiento. La selección inicial usa los ejemplos incluidos.

El formulario conservará el texto mientras esté montada la pantalla y el historial de consulta se mantendrá durante la sesión de la app. Las favoritas se guardan en el navegador, asociadas a la dirección utilizada. Cambiar de computadora, dirección o navegador podrá mostrar otro almacenamiento.

Los botones de envío de reportes están identificados como pendientes. Las notificaciones, la carga de fotos y el simulador de lluvia corresponden a entregas posteriores. Esta demostración servirá para revisar el front y sus estados.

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
