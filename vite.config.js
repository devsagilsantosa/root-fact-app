import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),

    // === PWA Plugin (Kriteria 3) ===
    VitePWA({
      // 'autoUpdate' = service worker otomatis update di background
      registerType: 'autoUpdate',

      // [Advanced] Daftarkan file model AI ke dalam precache
      // Artinya: saat app pertama dibuka & online, file-file ini langsung dicache
      // Sehingga saat offline, model TF.js tetap bisa dimuat dari cache
      includeAssets: [
        'favicon.ico',
        'icons/apple-touch-icon.png',
        // File model TF.js (Kriteria 3 Advanced - Offline AI Model)
        'model/metadata.json',
        'model/model.json',
        'model/weights.bin',
      ],

      // === Web App Manifest (Kriteria 3 Basic + Skilled) ===
      // Manifest ini yang membuat browser mengenali app sebagai PWA
      // dan memunculkan tombol "Install" di address bar
      manifest: {
        name: 'RootFacts - Vegetable Scanner',
        short_name: 'RootFacts',
        description:
          'Aplikasi AI untuk mengenali sayuran dan memberikan fakta menarik',
        theme_color: '#10b981',
        background_color: '#0f172a',
        display: 'standalone', // Tampil seperti app native (tanpa address bar)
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

      // === Workbox — Strategi Cache (Kriteria 3 Basic) ===
      workbox: {
        // Precache semua aset hasil build (HTML, CSS, JS)
        // Ini yang membuat halaman tetap terbuka saat offline
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],

        // Besarkan batas ukuran file untuk precache
        // Default 2MB tidak cukup untuk weights.bin yang besar
        maximumFileSizeToCacheInBytes: 50 * 1024 * 1024, // 50MB

        // Runtime caching: strategi untuk request yang tidak di-precache
        runtimeCaching: [
          {
            // Cache untuk Google Fonts
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 tahun
              },
            },
          },
          {
            // [Advanced] Cache untuk model Transformers.js dari HuggingFace CDN
            // Setelah download pertama, model tersimpan dan bisa dipakai offline
            urlPattern: /^https:\/\/huggingface\.co\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'transformers-model-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 hari
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },

      // Aktifkan PWA di mode development (untuk testing)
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
