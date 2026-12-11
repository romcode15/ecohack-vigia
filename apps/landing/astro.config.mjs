import { defineConfig } from 'astro/config';

const site = process.env.PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')
  || 'https://vigia-descargas.vercel.app';

// Sitio estático: Vercel sirve la carpeta dist/ sin adaptador.
export default defineConfig({
  site,
  output: 'static',
  build: { inlineStylesheets: 'always' },
});
