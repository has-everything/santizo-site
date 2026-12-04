// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // The site's address: canonical URLs, link previews, JSON-LD and the sitemap.
  // www is the primary domain in Vercel; santizo.com 308-redirects to it.
  site: 'https://www.santizo.com',
  // Old address of the Burning Man page. (/xr redirected to /work#xr from Oct
  // to Dec 2026, until the XR page came back.)
  redirects: { '/photos': '/burning-man' },
});
