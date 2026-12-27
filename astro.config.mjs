import { defineConfig } from 'astro/config';

// Static site. Cloudflare serves dist/ as Worker static assets; there is no backend.
// site is the public address: link previews and canonical links are built from it. Change it here when a domain is bought.
export default defineConfig({
  site: process.env.SITE_URL || 'https://istikan.y3uraba.workers.dev',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
});
