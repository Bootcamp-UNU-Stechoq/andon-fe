import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { watchDebounced } from '@vueuse/core'
import { useSharedFilterStore } from '../stores/sharedFilter'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const GROUP_BY = ['day', 'shift']

// '1,3' → [1, 3]; nilai yang bukan angka dibuang
function parseIds(value) {
  if (typeof value !== 'string' || value === '') return []
  return value.split(',').map(Number).filter(Number.isInteger)
}

/**
 * Parameter siap kirim ke BE. Nama parameter sama dengan BE, jadi hasil
 * fungsi ini juga dipakai langsung sebagai query URL.
 * Contoh: { from: '2026-10-01', to: '2026-10-07', machineIds: '1,3', groupBy: 'day' }
 */
export function toReportParams(filter) {
  const params = { from: filter.from, to: filter.to, groupBy: filter.groupBy }
  for (const key of ['machineIds', 'shiftIds', 'itemIds']) {
    if (filter[key].length > 0) params[key] = filter[key].join(',')
  }
  return params
}

/**
 * Menghubungkan filter bersama (Pinia) dengan query URL, lalu memanggil
 * `onChange` setelah filter berhenti berubah selama `debounce` milidetik.
 *
 * URL contoh: /analytics?from=2026-10-01&to=2026-10-07&machineIds=1,3&groupBy=day
 * Tautan ini bisa dibagikan dan akan menampilkan filter yang sama.
 *
 * Contoh:
 *   const { from, to, machineIds, params } = useSharedFilter({
 *     onChange: params => loadReport(params)
 *   })
 */
export function useSharedFilter({ onChange, debounce = 400 } = {}) {
  const route = useRoute()
  const router = useRouter()
  const store = useSharedFilterStore()
  const { from, to, machineIds, shiftIds, itemIds, groupBy } = storeToRefs(store)

  // 1. URL → store: nilai di URL (misalnya dari tautan yang dibagikan)
  //    mengalahkan nilai yang tersimpan di store
  const query = route.query
  if (DATE_PATTERN.test(query.from) && DATE_PATTERN.test(query.to)) {
    from.value = query.from
    to.value = query.to
  }
  if (query.machineIds !== undefined) machineIds.value = parseIds(query.machineIds)
  if (query.shiftIds !== undefined) shiftIds.value = parseIds(query.shiftIds)
  if (query.itemIds !== undefined) itemIds.value = parseIds(query.itemIds)
  if (GROUP_BY.includes(query.groupBy)) groupBy.value = query.groupBy

  const params = computed(() => toReportParams({
    from: from.value,
    to: to.value,
    machineIds: machineIds.value,
    shiftIds: shiftIds.value,
    itemIds: itemIds.value,
    groupBy: groupBy.value
  }))

  // Komponen seperti USelectMenu kadang mengganti array dengan array baru yang
  // isinya sama. Yang diawasi adalah teksnya, supaya data tidak dimuat ulang
  // bila isi filter sebenarnya tidak berubah.
  const paramsKey = computed(() => JSON.stringify(params.value))

  // 2. store → URL: langsung, supaya tautan selalu mencerminkan filter
  watch(paramsKey, () => {
    router.replace({ query: params.value })
  }, { immediate: true })

  // 3. store → muat data: ditunda sampai pengguna selesai mengubah filter
  if (onChange) {
    watchDebounced(paramsKey, () => onChange(params.value), { debounce })
    onChange(params.value)
  }

  return { from, to, machineIds, shiftIds, itemIds, groupBy, params, reset: store.reset }
}
