import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function resolveSiteUrl(): string {
  const raw =
    process.env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : '');
  return raw.trim().replace(/\/+$/, '');
}

function seoMetadataPlugin(): Plugin {
  const siteUrl = resolveSiteUrl();
  let outDir = 'dist';

  return {
    name: 'gcb-seo-metadata',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    transformIndexHtml(html) {
      const ogImageUrl = siteUrl ? `${siteUrl}/og-image.png` : '/og-image.png';
      let transformed = html.replace(/%SITE_OG_IMAGE%/g, ogImageUrl);

      if (siteUrl) {
        const canonicalTags = [
          `    <link rel="canonical" href="${siteUrl}/" />`,
          `    <meta property="og:url" content="${siteUrl}/" />`,
        ].join('\n');
        transformed = transformed.replace(
          '    <!-- Open Graph / Social Sharing -->',
          `${canonicalTags}\n\n    <!-- Open Graph / Social Sharing -->`,
        );
        transformed = transformed.replace(
          '"alternateName": "GCB",',
          `"alternateName": "GCB",\n        "url": "${siteUrl}/",\n        "image": "${ogImageUrl}",`,
        );
      }

      return transformed;
    },
    closeBundle() {
      if (!siteUrl || !fs.existsSync(outDir)) return;

      const today = new Date().toISOString().slice(0, 10);
      const sitemapPath = path.join(outDir, 'sitemap.xml');
      const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${siteUrl}/donate</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
</urlset>
`;
      fs.writeFileSync(sitemapPath, sitemapXml, 'utf8');

      const robotsPath = path.join(outDir, 'robots.txt');
      const robotsTxt = `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${siteUrl}/sitemap.xml
`;
      fs.writeFileSync(robotsPath, robotsTxt, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [seoMetadataPlugin()],
  server: {
    port: 4200,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
