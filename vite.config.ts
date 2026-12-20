import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// Destino del proxy /api (E2E apunta a otra API); por defecto el backend local.
const API_PROXY_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:4000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  server: {
    port: 5173,
    strictPort: true,
    // Same-origin: la cookie __Host- (secure, sameSite strict) y la validación de Origin
    // del backend exigen NO usar changeOrigin.
    proxy: { '/api': API_PROXY_TARGET },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'ui-vendor', test: /node_modules[\\/](@base-ui|@floating-ui|lucide-react|class-variance-authority|clsx|tailwind-merge)[\\/]/, priority: 20 },
            { name: 'data-vendor', test: /node_modules[\\/](@tanstack|zod|react-hook-form|@hookform|zustand)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})
