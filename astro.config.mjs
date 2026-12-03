import { defineConfig } from 'astro/config';

// Static site. Cloudflare serves dist/ as Worker static assets; there is no backend.
export default defineConfig({
  site: process.env.SITE_URL || 'https://istikan.workers.dev',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
});
