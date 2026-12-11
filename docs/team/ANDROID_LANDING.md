# Android firmado y página de descarga

La app web/API conserva https://ecohack-vigia.vercel.app. La landing se publica por separado en https://vigia-descargas.vercel.app. La descarga se aloja en GitHub Releases, no en el almacenamiento de reportes.

## Versiones y compilación

`deploy/android/release.json` fija versión, versionCode, paquete, nombre de APK y orígenes. Deben coincidir con `apps/mobile/app.json`. La actualización de avisos internos usa `0.1.2`, `com.vigia.app`, versionCode 3 y `vigia-v0.1.2.apk`, con el mismo certificado de la primera entrega. Las releases 0.1.0 y 0.1.1 permanecen inmutables. La landing habilita la nueva descarga únicamente después de comprobar su publicación real. [Entrega y límites](../project/milestones/avisos-internos-v012.md).

1. Integrar el código revisado y esperar el CI del SHA completo.
2. El propietario crea y sube una etiqueta ligera de la versión en ese SHA revisado. Ejecutar `Compilar y publicar Android` indicando ese SHA. Hace prebuild de Expo, Gradle release, firma propia y verificación con apksigner/aapt. Incluye JavaScript para funcionar sin Expo Go ni Metro, y apunta a la API HTTPS pública.
3. El job de publicación crea la release con APK, `SHA256SUMS` y `release-manifest.json`. Una release publicada no se sobreescribe. Para actualizar, incrementar versión/versionCode y cambiar los nombres en la configuración antes de generar otra.
4. Ejecutar `Publicar pagina de descarga` con el SHA revisado. Comprueba la release real y el certificado antes de habilitar el botón; obtiene tamaño y compatibilidad desde el APK inspeccionado. Construye Astro y publica solo archivos estáticos en el proyecto Vercel de descargas.

La selección de ABI inicial es arm64-v8a y x86_64. La compilación no acredita compatibilidad con dispositivos Android de 32 bits ni aceptación física. La versión mínima efectiva se lee con aapt y se muestra en la página; no se presupone a partir del número de Expo.

Si falla únicamente la publicación, reutilizar el artefacto con el campo opcional `build_run_id` del workflow Android o con `Publicar APK firmado existente`. Se comprueban run de origen, job build aprobado, CI del SHA, versión, certificado, hash, tamaño y etiqueta. No se recompila ni se necesitan claves de firma para recuperar esa publicación. La etiqueta debe apuntar exactamente al SHA del APK y no se mueve. El token de Actions conserva solo Contents de escritura y Actions de lectura; no se copia el token amplio del propietario a Secrets. El publicador no envía `target_commitish`, evitando la restricción de GitHub sobre cambios de workflows en esa revisión. [Regla de GitHub](https://docs.github.com/en/rest/releases/releases#create-a-release).

La comprobación de CI y etiqueta se hace antes de instalar dependencias o compilar. Si falta la etiqueta o apunta a otra revisión, se detiene sin gastar una compilación nativa. La clave de firma tampoco se entrega a ese paso de comprobación.

## Firma y secretos

El certificado público y su huella están en `deploy/android/release-certificate.json`. El keystore privado está en `data/runtime/android-signing/vigia-release.p12`; contraseñas y alias están en `apps/api/.env.android-signing.local`. Ambos están ignorados por Git. Guardar una copia privada de recuperación de ambos archivos fuera del repositorio; perder la clave impide actualizar instalaciones con la misma identidad.

Actions utiliza el entorno `vigia-android`: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. El paso de firma recibe estos valores después de compilar y borra su archivo temporal al terminar. Ni el APK, la release ni la landing llevan el keystore o contraseñas. El permiso `contents:write` se limita al job que publica los artefactos verificados.

La landing reutiliza `VERCEL_TOKEN` del entorno `vigia-cloud`, con variables públicas `VERCEL_ORG_ID`, `VIGIA_LANDING_PROJECT_ID` y `VIGIA_LANDING_ORIGIN`. La web/API utiliza su proyecto separado. Un despliegue de la landing no cambia credenciales de base de datos, reportes o publicación del motor.

## Desarrollo local

```powershell
npm.cmd --prefix apps/landing ci
npm.cmd run landing:dev
npm.cmd run landing:build
node --test tests/distribution.test.mjs
```

Sin validación de release, la landing local muestra descarga en preparación y conserva el acceso web. No habilitar `PUBLIC_APK_AVAILABLE` manualmente en producción. El workflow configura ese valor tras comprobar los assets y la respuesta del enlace.

## Mapa web y comprobaciones

`mobile:sync` genera las páginas estáticas `/maps/risk.html` y `/maps/reports.html`, además de sus variantes con movimiento reducido. Son código propio y Leaflet empaquetado, servidos desde el mismo origen del export web. El iframe no usa origen opaco: `srcdoc` y el sandbox de origen anónimo impedían enviar Referer incluso con una URL estática. La política `origin` envía solo el origen a OpenStreetMap. No se ejecutan scripts remotos ni HTML de reportes; las etiquetas se asignan como texto y el puente solo acepta mensajes de su ventana asociada. Ante error de teselas se retira el fondo roto, permanecen las geometrías y aparece un mensaje con alternativa de consulta. El fondo carga de forma automática. Si falla, se ofrece el botón de reintento sin perder la zona o el borrador.

Las pruebas de navegador comprueban Referer y respuesta 403 con peticiones controladas; no descargan mapas completos ni prueban disponibilidad permanente de un servicio externo. La aceptación pública comprueba una vista real sin interceptar teselas. [Política del proveedor](https://operations.osmfoundation.org/policies/tiles/).

## Alcance

Este tramo distribuye Android y web, y corrige el fondo cartográfico. No habilita proveedores push Android/Web Push ni acredita su entrega. F6 conserva ese trabajo y F7 la aceptación física/usabilidad del candidato. El APK no implica exactitud predictiva ni transforma la moderación en verificación del incidente.
