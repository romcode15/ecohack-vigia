# Vigía · Página de descarga

Sitio estático en Astro para abrir Vigía en web o descargar Android. Proyecto Vercel separado: https://vigia-descargas.vercel.app. [Guía vigente de publicación, firma y recuperación](../../docs/team/ANDROID_LANDING.md).

## Desarrollo

Requiere Node.js 22.23.4 o superior. Desde la raíz del repositorio:

```powershell
npm.cmd --prefix apps/landing ci
npm.cmd run landing:dev     # http://localhost:4321
npm.cmd run landing:build   # genera apps/landing/dist
```

## Configuración

Todo lo editable está en `src/config.ts`:

| Constante | Uso |
| --- | --- |
| `APK_URL` | Asset definido por `deploy/android/release.json`, actualmente `v0.1.0/vigia-v0.1.0.apk` |
| `APK_AVAILABLE` | Solo se habilita tras verificar la release real mediante el workflow |
| `WEB_APP_URL` | Aplicación pública para iPhone y computadoras |
| `SITE_URL` | URL canónica y de Open Graph. En Vercel se toma sola de `VERCEL_PROJECT_PRODUCTION_URL`; se puede fijar con la variable `PUBLIC_SITE_URL` |
| `APK_SIZE` | Tamaño mostrado bajo el botón, por ejemplo `'~12 MB'`. Vacío hasta tener el APK real |
| `ANDROID_MIN` | Compatibilidad real inspeccionada en el APK firmado |

## Despliegue en Vercel

El proyecto `vigia-descargas` sirve el resultado estático de Astro y se publica con `deploy-landing.yml`. No importar el repositorio de nuevo ni cambiar el proyecto de la API. El workflow usa el SHA revisado, comprueba la release y configura el dominio público.

Para comprobar la vista previa al compartir por WhatsApp, abrir la URL en https://www.opengraph.xyz o enviar el enlace en un chat.

## Imágenes

`public/` contiene los logos oficiales (fondo transparente), `og-image.png` (1200×630), `favicon.ico` y `mapa-damas.jpg`, una captura de la app v1.0 en Expo Go con mapa base de OpenStreetMap.
