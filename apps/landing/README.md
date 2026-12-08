# Vigía · Página de descarga

Sitio estático en Astro para que el jurado del EcoHack ESPE 2026 escanee un QR, abra la página y descargue el APK de Vigía v1.0.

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
| `APK_URL` | Archivo del GitHub Release `v1.0.0`. Subir el APK con el nombre exacto `vigia-v1.0.apk` |
| `SITE_URL` | URL del QR y de Open Graph. En Vercel se toma sola de `VERCEL_PROJECT_PRODUCTION_URL`; se puede fijar con la variable `PUBLIC_SITE_URL` |
| `APK_SIZE` | Tamaño mostrado bajo el botón, por ejemplo `'~12 MB'`. Vacío hasta tener el APK real |
| `ANDROID_MIN` | Expo SDK 58 compila con minSdk 24 (Android 7.0) |

## Despliegue en Vercel

1. En vercel.com, **Add New → Project** e importar `romcode15/ecohack-vigia`.
2. **Root Directory**: `apps/landing`. Vercel detecta Astro (build `npm run build`, salida `dist`).
3. Opcional: en **Settings → Domains** usar `vigia-app.vercel.app` si está libre. El QR se regenera en cada build con el dominio de producción, así que no hay que cambiar el código.

Para comprobar la vista previa al compartir por WhatsApp, abrir la URL en https://www.opengraph.xyz o enviar el enlace en un chat.

## Imágenes

`public/` contiene los logos oficiales (fondo transparente), `og-image.png` (1200×630), `favicon.ico` y `mapa-damas.jpg`, una captura de la app v1.0 en Expo Go con mapa base de OpenStreetMap.
