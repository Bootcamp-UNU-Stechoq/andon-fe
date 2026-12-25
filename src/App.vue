<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useColorMode, useOnline } from '@vueuse/core'
import { id } from '@nuxt/ui/locale'

const APP_NAME = 'Andon & OEE'

const route = useRoute()
const colorMode = useColorMode()
const themeColor = computed(() => colorMode.value === 'dark' ? '#18181b' : '#ffffff')
// Judul tab dari definePage({ meta: { title } }); halaman detail boleh menimpanya dengan useHead
const title = computed(() => route.meta.title ? `${route.meta.title} · ${APP_NAME}` : APP_NAME)

useHead({
  title,
  meta: [
    { name: 'theme-color', content: themeColor }
  ]
})

const online = useOnline()

/*
 * Pengaman terakhir: halaman yang gagal digambar diganti pesan dan tombol muat
 * ulang, bukan layar kosong. Error dari tombol atau watcher tidak mengganti
 * halaman, karena isinya masih utuh. `info` berupa teks saat dev dan kode
 * alamat dokumentasi (…/#runtime-0) di hasil build:
 *   0 setup, 1 render, 15 pembaruan komponen
 */
const RENDER_ERROR = /setup function|render function|component update|#runtime-(0|1|15)$/
const crashed = ref(false)

onErrorCaptured((error, _instance, info) => {
  if (RENDER_ERROR.test(info)) {
    crashed.value = true
    console.error(error)
    return false
  }
})

watch(() => route.fullPath, () => {
  crashed.value = false
})

function reload() {
  window.location.reload()
}
</script>

<template>
  <Suspense>
    <!-- Teks bawaan komponen Nuxt UI (Cari…, Tidak ada data, dll.) dalam bahasa Indonesia -->
    <UApp :locale="id">
      <div
        v-if="!online"
        role="status"
        class="fixed inset-x-0 top-0 z-100 flex items-center justify-center gap-2 bg-warning px-4 py-1.5 text-sm font-medium text-inverted"
      >
        <UIcon name="i-lucide-wifi-off" class="size-4 shrink-0" />
        Perangkat tidak terhubung ke jaringan. Data di layar bisa usang.
      </div>

      <UEmpty
        v-if="crashed"
        icon="i-lucide-bug"
        title="Halaman gagal ditampilkan"
        description="Terjadi kesalahan tak terduga. Muat ulang halaman; bila berulang, laporkan ke tim TI beserta langkah terakhir Anda."
        :actions="[
          { label: 'Muat ulang', icon: 'i-lucide-refresh-cw', onClick: reload },
          { label: 'Ke beranda', to: '/', color: 'neutral', variant: 'outline' }
        ]"
        variant="naked"
        class="min-h-svh"
      />
      <RouterView v-else />
    </UApp>
  </Suspense>
</template>
