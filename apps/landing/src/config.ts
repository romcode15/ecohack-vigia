/** Release v1.0.0 de GitHub: subir ahí el archivo con este nombre exacto. */
export const APK_URL = 'https://github.com/romcode15/ecohack-vigia/releases/download/v1.0.0/vigia-v1.0.apk';

/**
 * URL pública de la página (también la del QR). En Vercel se toma sola del dominio de producción,
 * así el QR siempre apunta al sitio desplegado aunque el nombre del proyecto cambie.
 */
export const SITE_URL = process.env.PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')
  || 'https://vigia-app.vercel.app';

export const VERSION = '1.0.0';

/** Expo SDK 58 compila con minSdk 24. */
export const ANDROID_MIN = 'Android 7.0 o superior';

/** Completar con el tamaño real cuando el APK esté publicado, por ejemplo '~12 MB'. */
export const APK_SIZE: string | null = null;
