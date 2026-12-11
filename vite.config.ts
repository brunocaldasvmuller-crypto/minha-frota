import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// No GitHub Pages o site fica em /<nome-do-repositorio>/. O workflow informa isso em BASE_PATH.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  build: { chunkSizeWarningLimit: 600 },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Minha Frota',
        short_name: 'Frota',
        description: 'Acompanhamento dos nossos carros na gestora',
        lang: 'pt-BR',
        theme_color: '#1d4ed8',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Guarda só o próprio app. As chamadas à API do GitHub nunca são guardadas pelo service worker:
        // a cópia offline dos dados é feita pelo próprio app.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        // o leitor de PDF (pdf.js) passa de 2 MB; fica guardado para funcionar sem internet
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
