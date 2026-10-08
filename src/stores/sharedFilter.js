import { ref } from 'vue'
import { defineStore } from 'pinia'
import { today } from '@internationalized/date'
import { TIMEZONE } from '../utils/date'

// Rentang bawaan: 7 hari terakhir, dalam tanggal produksi WIB
function defaultRange() {
  const end = today(TIMEZONE)
  return { from: end.subtract({ days: 6 }).toString(), to: end.toString() }
}

/*
 * Filter bersama untuk semua halaman Analytics. Karena disimpan di Pinia,
 * pilihan pengguna tetap sama saat berpindah antarhalaman Analytics.
 * Nama field SAMA dengan parameter BE (from, to, machineIds, shiftIds,
 * itemIds, groupBy). Sinkronisasi dengan query URL diatur di
 * composables/useSharedFilter.js.
 */
export const useSharedFilterStore = defineStore('sharedFilter', () => {
  const from = ref(defaultRange().from) // 'yyyy-MM-dd', tanggal produksi WIB
  const to = ref(defaultRange().to)
  /** @type {import('vue').Ref<number[]>} */
  const machineIds = ref([])
  /** @type {import('vue').Ref<number[]>} */
  const shiftIds = ref([])
  /** @type {import('vue').Ref<number[]>} */
  const itemIds = ref([])
  const groupBy = ref('day') // 'day' atau 'shift'

  function reset() {
    const range = defaultRange()
    from.value = range.from
    to.value = range.to
    machineIds.value = []
    shiftIds.value = []
    itemIds.value = []
    groupBy.value = 'day'
  }

  return { from, to, machineIds, shiftIds, itemIds, groupBy, reset }
})
