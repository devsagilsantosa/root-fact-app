import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',

      // Daftarkan semua aset statis ke precache termasuk model AI
      includeAssets: [
        'favicon.ico',
        'icons/*.png',
        'model/metadata.json',
        'model/model.json',
        'model/weights.bin',
        'screenshots/screenshot-wide.png',
      ],

      manifest: {
        name: 'RootFacts - Vegetable Scanner',
        short_name: 'RootFacts',
        description:
          'Aplikasi AI untuk mengenali sayuran dan memberikan fakta menarik',
        theme_color: '#10b981',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'icons/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icons/apple-touch-icon.png',
            sizes: '180x180',
            type: 'image/png',
          },
        ],
        screenshots: [
          {
            src: 'screenshots/screenshot-wide.png',
            sizes: '1280x720',
            type: 'image/png',
            form_factor: 'wide',
          },
        ],
      },

      workbox: {
        // Precache semua aset hasil build + file statis
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,json,bin}'],

        // Naikkan batas ukuran file agar weights.bin ikut tercache
        maximumFileSizeToCacheInBytes: 100 * 1024 * 1024, // 100MB

        // Jangan skip waiting — langsung aktifkan SW baru
        skipWaiting: true,
        clientsClaim: true,

        runtimeCaching: [
          {
            // Cache Google Fonts stylesheet
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: {
                maxEntries: 5,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
          {
            // Cache Google Fonts file (woff2, dll)
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Cache model Transformers.js dari HuggingFace CDN
            urlPattern: /^https:\/\/huggingface\.co\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'transformers-model-cache',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Cache CDN jsdelivr (TensorFlow.js jika dimuat via CDN)
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cdn-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },

      devOptions: {
        enabled: true,
        type: 'module',
      },
    }),
  ],

  server: {
    port: 3002,
    host: true,
  },
});
