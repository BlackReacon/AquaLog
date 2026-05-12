import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'path';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  server: {
    port: 5173,
    open: false,
    host: true,
    proxy: {
      // Backend wird von Vite gespiegelt – so bleibt das Frontend
      // unter "/api/..." aufrufbar und der Refresh-Cookie funktioniert
      // ohne CORS-Sonderlocke.
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://localhost:3100',
        changeOrigin: false,
        secure: false
      }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2020',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        impressum: resolve(__dirname, 'impressum.html'),
        datenschutz: resolve(__dirname, 'datenschutz.html')
      }
    }
  },
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      devOptions: { enabled: false },
      includeAssets: [
        'fonts/inter-latin.woff2',
        'fonts/inter-latin-ext.woff2',
        'assets/icon-192.png',
        'assets/icon-512.png'
      ],
      manifest: {
        name: 'AquaLog – Aquarium Tagebuch',
        short_name: 'AquaLog',
        description: 'Aquarium-Tagebuch mit Wasserwerten, Foto-Tagebuch, Smart Reminders, Züchter-Modul und Vereins-Modus.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#020617',
        theme_color: '#020617',
        lang: 'de',
        categories: ['lifestyle', 'utilities', 'productivity'],
        icons: [
          { src: '/assets/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/assets/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/assets/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/assets/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // Alle vom Build erzeugten Assets werden gecacht (JS, CSS, HTML)
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,json}'],
        // Chart.js liegt im public/ und ist im Bundle nicht verlinkt – muss
        // manuell hinzugefügt werden
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/assets/chart'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'aqualog-vendor',
              expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 * 30 }
            }
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/fonts/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'aqualog-fonts',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }
            }
          }
        ]
      }
    })
  ]
});
