import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueRouter from 'vue-router/vite'
import vueLayouts from 'vite-plugin-vue-layouts'
import ui from '@nuxt/ui/vite'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    // ECharts (impor on-demand) tetap sekitar 650 kB sebelum gzip; batas
    // dinaikkan agar build tidak dipenuhi peringatan untuk halaman grafik
    chunkSizeWarningLimit: 800
  },
  optimizeDeps: {
    // Paket yang hanya dipakai halaman tertentu didaftarkan di sini agar
    // dioptimasi sejak awal. Tanpa ini, Vite memuat ulang halaman saat
    // halaman grafik/andon/analytics pertama kali dibuka ketika `pnpm dev`.
    include: [
      'echarts/core',
      'echarts/charts',
      'echarts/components',
      'echarts/renderers',
      'vue-echarts',
      'socket.io-client',
      'xlsx',
      'zod',
      'vue-router/experimental',
      'date-fns',
      'date-fns/locale',
      '@date-fns/tz',
      '@internationalized/date'
    ]
  },
  plugins: [
    // Vue DevTools hanya aktif saat `pnpm dev`, tidak ikut ke hasil build.
    // componentInspector dimatikan karena gagal mem-parse modul virtual
    // definePage() dari vue-router (lihat docs/KEPUTUSAN.md).
    vueDevTools({ componentInspector: false }),
    vueRouter({
      dts: 'src/route-map.d.ts'
    }),
    vueLayouts(),
    vue(),
    ui({
      ui: {
        colors: {
          primary: 'green',
          neutral: 'zinc'
        }
      }
    })
  ]
})
