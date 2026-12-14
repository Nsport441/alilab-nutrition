import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

const installManifest = {
  lang: 'en',
  dir: 'ltr',
  name: 'AliLab Nutrition',
  short_name: 'AliLab Nutri',
  description: 'AliLab Nutrition — personal nutrition tracking, based on NutriTrace',
  theme_color: '#071C39',
  background_color: '#071C39',
  display: 'standalone',
  orientation: 'portrait-primary',
  // Relative URLs — browsers resolve them against the manifest's own
  // location. This makes PWA install work whether the app is mounted
  // at root (`/`) or at a subpath (`/nutritrace/`) without rebuilding.
  // The start URL also supplies the install identity for both languages.
  start_url: './',
  scope: './',
  icons: [
    { src: 'icons/alilab-nutrition-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/alilab-nutrition-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/alilab-nutrition-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: 'icons/alilab-nutrition-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
};

const persianManifest = {
  ...installManifest,
  lang: 'fa',
  dir: 'rtl',
  name: 'تغذیهٔ علی‌لب',
  short_name: 'تغذیهٔ علی‌لب',
  description: 'ثبت و پایش تغذیهٔ شخصی با تغذیهٔ علی‌لب',
};

export default defineConfig({
  // Use relative asset URLs so the bundle works regardless of the path the
  // server is mounted at. Combined with server-side BASE_URL support, this
  // lets the same image run at `/`, `/nutritrace/`, or any other prefix
  // without a rebuild.
  base: './',
  server: {
    proxy: {
      '/api':     'http://localhost:3001',
      '/uploads': 'http://localhost:3001',
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'charts':  ['chart.js'],
          'jszip':   ['jszip'],
          'emoji':   ['emoji-picker-element'],
        }
      }
    }
  },
  // Capacitor native build: output to dist/ (default) — capacitor.config.ts points webDir here
  // The build is identical for web and native; platform branching happens at runtime via platform.js
  plugins: [
    svelte(),
    {
      name: 'alilab-persian-manifest',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'manifest-fa.webmanifest', source: JSON.stringify(persianManifest) });
      },
    },
    VitePWA({
      // 'prompt' downloads new bundles but WAITS for the app to
      // call updateSW(true) before activating. That's what lets us
      // show a "Reload" banner instead of swapping the page out from
      // under the user with no warning. See src/lib/pwa-update.js
      // for the Svelte-side bridge.
      registerType: 'prompt',
      includeAssets: ['icons/alilab-nutrition-192.png', 'icons/alilab-nutrition-512.png'],
      workbox: {
        // Precache the whole app shell, not just the fallback page. Without
        // this a reload with no connection loaded index.html and then failed
        // to fetch its own JavaScript, so the installed app looked broken
        // exactly when offline mode was supposed to carry it (#211).
        globPatterns: ['**/*.{js,mjs,css,html,woff2,woff,ttf,png,svg,ico,webmanifest}'],
        // The barcode scanner libraries are left out: scanning is only useful
        // with a connection anyway. The brand icons are added separately so the
        // offline screen and installed app keep their logo.
        globIgnores: ['vendor/**', 'icons/**', '**/*.map'],
        // Chart, zip and emoji chunks are over the 2 MiB default.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Navigation still prefers the network (see the NetworkFirst route
        // below, 3s timeout) so a deploy is picked up at once; the precached
        // index.html is what answers when the server can't be reached.
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
        cleanupOutdatedCaches: true,
        // Keep skipWaiting + clientsClaim: once WE call updateSW(true)
        // from the banner's Reload button, workbox activates immediately
        // and takes control of open tabs on next navigation.
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // Navigation: network first (3s timeout), cache index.html for
            // offline use. Deploys are picked up instantly because the
            // network response always wins when the server is reachable.
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages-cache',
              networkTimeoutSeconds: 3,
            }
          },
          {
            // Food photos served by your own instance. Cache first: an image
            // never changes under its filename, so this is what makes the
            // diary and the food list look right offline instead of showing
            // broken thumbnails (#211).
            urlPattern: ({ url }) => url.pathname.includes('/uploads/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'uploads-cache',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            }
          },
          {
            // Product photos for foods taken from Open Food Facts.
            urlPattern: /^https:\/\/images\.openfoodfacts\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'off-images-cache',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            }
          },
          {
            urlPattern: /^https:\/\/world\.openfoodfacts\.org\/.*/i,
            handler: 'NetworkFirst',
            options: { cacheName: 'off-api-cache', expiration: { maxEntries: 50, maxAgeSeconds: 86400 } }
          }
        ]
      },
      manifest: installManifest
    })
  ]
});
