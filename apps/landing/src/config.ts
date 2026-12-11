import release from '../../../deploy/android/release.json';
export const APK_URL = 'https://github.com/romcode15/ecohack-vigia/releases/download/' + release.tag + '/' + release.apk;
/** Enabled only after the workflow verifies the published signed APK. */
export const APK_AVAILABLE = process.env.PUBLIC_APK_AVAILABLE === 'true';
export const WEB_APP_URL = process.env.PUBLIC_WEB_APP_URL || release.apiOrigin;
export const RELEASE_URL = 'https://github.com/romcode15/ecohack-vigia/releases/tag/' + release.tag;
export const RELEASE_REVISION = process.env.PUBLIC_RELEASE_REVISION || 'local';

/**
 * URL pública de la página (enlace canónico y Open Graph). En Vercel se toma sola del dominio de producción,
 * así siempre apunta al sitio desplegado aunque el nombre del proyecto cambie.
 */
export const SITE_URL = process.env.PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')
  || release.landingOrigin;

export const VERSION = release.version;

/** Taken from aapt inspection of the signed artifact, never guessed from Expo. */
export const ANDROID_MIN = process.env.PUBLIC_ANDROID_MIN || 'Compatibilidad pendiente de comprobar';

/** Completar con el tamaño real cuando el APK esté publicado, por ejemplo '~12 MB'. */
export const APK_SIZE: string | null = process.env.PUBLIC_APK_SIZE || null;
