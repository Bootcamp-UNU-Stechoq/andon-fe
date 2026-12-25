<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useFullscreen } from '@vueuse/core'
import KioskClock from '../components/KioskClock.vue'

// Layout layar penuh tanpa sidebar untuk Operator Playground dan Andon.
// Dipakai lewat definePage({ meta: { layout: 'kiosk' } }).
//
// Bilah atas punya dua tempat kosong yang diisi halaman dengan <Teleport>:
//   #kiosk-title   nama mesin atau judul halaman
//   #kiosk-status  ConnectionBadge milik halaman (hanya halaman yang tahu
//                  socket mana yang dipakai dan berapa antreannya)
// Contoh di halaman:
//   <Teleport defer to="#kiosk-status">
//     <ConnectionBadge :connected="connected" size="xl" />
//   </Teleport>
//
// meta.back: tujuan tombol kembali (bawaan beranda); false = tanpa tombol.
//
// Kaidah layar sentuh:
//   - tombol minimal size="xl" dengan tinggi sentuh ≥ 64 px (kelas min-h-16)
//   - angka terbesar minimal 48 px pada layar 1080p (kelas text-5xl ke atas)
//   - tidak ada konfirmasi berlapis; satu tekan = satu aksi
//   - jam per detik ada di KioskClock, agar yang dirender ulang hanya jam
// Di ponsel bilah atas dirapatkan supaya isi halaman tetap kebagian tempat.

const route = useRoute()
const back = computed(() => route.meta.back ?? '/')

// Layar TV dan tablet: satu tombol menyembunyikan bilah peramban
const { isSupported, isFullscreen, toggle } = useFullscreen(document.documentElement)
</script>

<template>
  <div class="flex min-h-svh flex-col bg-default">
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-default px-3 py-2 sm:px-6 sm:py-3">
      <div class="flex min-w-0 items-center gap-2 sm:gap-3">
        <UButton
          v-if="back"
          :to="back"
          icon="i-lucide-arrow-left"
          size="xl"
          color="neutral"
          variant="ghost"
          aria-label="Kembali"
          class="min-h-12 min-w-12 justify-center sm:min-h-16 sm:min-w-16"
        />
        <h1 id="kiosk-title" class="min-w-0 truncate text-xl font-bold text-highlighted sm:text-3xl" />
      </div>

      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <KioskClock class="text-base font-semibold text-highlighted sm:text-2xl" />
        <div id="kiosk-status" />
        <UButton
          v-if="isSupported"
          :icon="isFullscreen ? 'i-lucide-minimize' : 'i-lucide-maximize'"
          size="xl"
          color="neutral"
          variant="ghost"
          :aria-label="isFullscreen ? 'Keluar dari layar penuh' : 'Layar penuh'"
          class="hidden min-h-16 min-w-16 justify-center sm:inline-flex"
          @click="toggle"
        />
      </div>
    </header>

    <main class="flex flex-1 flex-col p-3 sm:p-6">
      <!-- key: pindah dari /andon/MC-01 ke /andon/MC-02 membuat halaman baru,
           sehingga langganan mesin lama ditutup dan yang baru dibuka -->
      <RouterView :key="route.path" />
    </main>
  </div>
</template>
