import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { BARCELONA_BOUNDS } from './src/utils/location';

// Precache Barcelona, not all 2,429 Catalunya tiles: SW installation waits for
// every precache request, including on slow mobile connections.
function barcelonaTilePatterns() {
  const [west, south, east, north] = BARCELONA_BOUNDS;
  const patterns: string[] = [];
  for (let zoom = 0; zoom <= 12; zoom++) {
    const scale = 2 ** zoom;
    const tileX = (lng: number) => Math.floor((lng + 180) / 360 * scale);
    const tileY = (lat: number) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * scale);
    for (let x = tileX(west); x <= tileX(east); x++) {
      for (let y = tileY(north); y <= tileY(south); y++) {
        patterns.push(`tiles-vector/catalunya/${zoom}/${x}/${y}.pbf`);
      }
    }
  }
  return patterns;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        manifest: {
          name: 'Oasis – Fuentes de Agua',
          short_name: 'Oasis',
          description: 'Encuentra fuentes de agua potable cerca de ti. Para corredores, ciclistas y senderistas.',
          id: '/',
          start_url: '/',
          scope: '/',
          theme_color: '#3b82f6',
          background_color: '#f9fafb',
          display: 'standalone',
          display_override: ['standalone', 'fullscreen'],
          orientation: 'portrait-primary',
          categories: ['navigation', 'sports', 'utilities'],
          lang: 'es',
          icons: [
            {
              src: '/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable'
            },
            {
              src: '/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable'
            }
          ],
          shortcuts: [
            {
              name: 'Buscar fuentes cercanas',
              short_name: 'Buscar',
              description: 'Abre el mapa con fuentes cercanas',
              url: '/',
              icons: [{ src: '/icon.svg', sizes: '96x96' }]
            }
          ]
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2}', ...barcelonaTilePatterns()],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          navigateFallback: '/index.html',
          // Cache map tiles and Overpass API responses for offline use
          runtimeCaching: [
            {
              urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/tiles-vector/catalunya/'),
              handler: 'CacheFirst',
              options: { cacheName: 'catalunya-vector-tiles', expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true } }
            },
            {
              urlPattern: /^https:\/\/.*\.tile\.openstreetmap\.org\/.*/i,
              handler: 'CacheFirst',
              options: { cacheName: 'osm-tiles', expiration: { maxEntries: 500, maxAgeSeconds: 7 * 24 * 60 * 60 } }
            },
            {
              urlPattern: /^https:\/\/.*\.basemaps\.cartocdn\.com\/.*/i,
              handler: 'CacheFirst',
              options: { cacheName: 'carto-tiles', expiration: { maxEntries: 500, maxAgeSeconds: 7 * 24 * 60 * 60 } }
            },
            {
              urlPattern: /^https:\/\/overpass-.*/i,
              handler: 'NetworkFirst',
              options: { cacheName: 'overpass-api', expiration: { maxEntries: 50, maxAgeSeconds: 5 * 60 } }
            }
          ]
        }
      })
    ],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
