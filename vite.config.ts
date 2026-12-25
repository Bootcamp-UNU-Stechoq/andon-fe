import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueRouter from 'vue-router/vite'
import vueLayouts from 'vite-plugin-vue-layouts'
import ui from '@nuxt/ui/vite'
import vueDevTools from 'vite-plugin-vue-devtools'

// Alamat BE untuk proxy pnpm dev dan pnpm preview. Bukan variabel VITE_,
// jadi tidak ikut ke hasil build. Contoh: API_PROXY_TARGET=http://localhost:3100 pnpm dev
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000'

// Satu aturan proxy untuk dev dan preview, agar preview menguji hasil build
// dengan jalur yang sama seperti di Vercel (REST relatif /api/v1).
const apiProxy = {
  '/api': { target: apiTarget, changeOrigin: true },
  // Endpoint khusus server tiruan (/contoh/antrean)
  '/__mock': { target: apiTarget, changeOrigin: true },
  // Socket.IO bila VITE_SOCKET_URL kosong: tersambung ke asal yang sama lalu diteruskan
  '/socket.io': { target: apiTarget, changeOrigin: true, ws: true }
}

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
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
      // Halaman contoh dan latihan hanya ada saat `pnpm dev`. route-map.d.ts
      // ditulis saat dev saja agar isinya tidak bolak-balik berubah oleh build.
      exclude: command === 'build' ? ['src/pages/contoh/**', 'src/pages/latihan/**'] : [],
      dts: command === 'build' ? false : 'src/route-map.d.ts'
    }),
    vueLayouts(),
    vue(),
    ui({
      // Ikon lucide yang dipakai ditanam ke hasil build. Tanpa ini ikon diambil
      // dari api.iconify.design saat aplikasi berjalan, sehingga hilang di
      // jaringan pabrik yang tidak punya akses internet.
      // Berkas .js ikut dipindai karena ikon menu dan status mesin ada di src/config.
      icon: { clientBundle: { scan: { globInclude: ['src/**/*.{vue,js,ts}'] }, sizeLimitKb: 0 } },
      ui: {
        colors: {
          primary: 'green',
          neutral: 'zinc'
        },
        // Gaya tabel template dashboard Nuxt UI: judul kolom dalam bilah
        // membulat. Diatur di sini agar semua tabel sama tanpa `:ui` per halaman.
        table: {
          slots: {
            base: 'border-separate border-spacing-0',
            thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
            tbody: 'divide-y-0 [&>tr]:last:[&>td]:border-b-0',
            th: 'py-2 font-medium first:rounded-l-lg last:rounded-r-lg border-y border-default first:border-l last:border-r',
            td: 'py-3 border-b border-default',
            separator: 'h-0'
          }
        }
      }
    })
  ]
}))
