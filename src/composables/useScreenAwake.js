import { onMounted, onUnmounted } from 'vue'
import { useWakeLock } from '@vueuse/core'

/**
 * Menjaga layar tablet dan TV tetap menyala selama halaman dibuka. Peramban
 * tanpa Wake Lock (atau halaman http biasa) mengabaikannya. Kunci yang lepas
 * saat tab disembunyikan dipasang ulang oleh useWakeLock ketika tab kembali.
 */
export function useScreenAwake() {
  const { isSupported, request, release } = useWakeLock()

  onMounted(() => {
    if (isSupported.value) request('screen').catch(() => {}) // baterai lemah atau ditolak pengguna
  })
  onUnmounted(() => {
    release().catch(() => {})
  })
}
