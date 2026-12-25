import { onUnmounted } from 'vue'
import { usePlantOverviewStore } from '../stores/plantOverview'

/**
 * Papan seluruh mesin untuk satu halaman: berlangganan saat halaman dibuka,
 * dilepas saat ditutup. Halaman wajib memastikan izin andon:read.
 *
 * Contoh:
 *   const { rows, counts, connected } = storeToRefs(usePlantOverview())
 */
export function usePlantOverview() {
  const store = usePlantOverviewStore()
  store.start()
  onUnmounted(store.stop)
  return store
}
