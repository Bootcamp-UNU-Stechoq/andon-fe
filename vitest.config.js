import { defineConfig } from 'vitest/config'

// Tes unit hanya untuk logika murni (utils, store, antrean), jadi cukup
// lingkungan Node tanpa DOM. Konfigurasi ini terpisah dari vite.config.ts
// agar plugin Nuxt UI dan router tidak ikut dimuat saat tes.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js']
  }
})
