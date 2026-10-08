import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'

// Nilai filter yang berarti "tanpa filter". Dipakai karena USelect tidak
// menerima nilai string kosong.
export const ALL = 'all'

function toPositiveInt(value, fallback) {
  const number = Number.parseInt(value, 10)
  return Number.isInteger(number) && number > 0 ? number : fallback
}

/**
 * Logika halaman daftar: paginasi, pencarian, dan filter, semuanya
 * tersinkron ke query URL dengan NAMA PARAMETER YANG SAMA DENGAN BE
 * (?search=pagi&active=true&page=2&limit=20). Dengan begitu tampilan tetap
 * sama setelah halaman dimuat ulang atau tautannya dibagikan.
 *
 * @param {(params: object) => Promise<{ rows: object[], meta: { page: number, limit: number, total: number } }>} fetcher
 *   fungsi API, misalnya list dari api/shifts.js
 * @param {{ limit?: number, filters?: Record<string, string> }} options
 *   filters berisi nilai bawaan tiap filter, misalnya { active: ALL }
 *
 * Contoh:
 *   const { rows, meta, loading, error, reload, search, page, filters } =
 *     useCrudList(shiftsApi.list, { filters: { active: ALL } })
 */
export function useCrudList(fetcher, options = {}) {
  const route = useRoute()
  const router = useRouter()

  const defaultLimit = options.limit ?? 20
  const filterDefaults = options.filters ?? {}

  // Nilai awal dibaca dari URL. Nilai di URL selalu string.
  const page = ref(toPositiveInt(route.query.page, 1))
  const limit = ref(toPositiveInt(route.query.limit, defaultLimit))
  const search = ref(String(route.query.search ?? ''))
  const filters = reactive(Object.fromEntries(
    Object.entries(filterDefaults).map(([key, value]) => [key, String(route.query[key] ?? value)])
  ))

  const rows = ref([])
  const meta = ref({ page: page.value, limit: limit.value, total: 0 })
  const loading = ref(false)
  /** @type {import('vue').Ref<import('../api/errors').ApiError | null>} */
  const error = ref(null)

  // Pencarian menunggu 300 ms setelah pengguna berhenti mengetik,
  // supaya tidak mengirim satu permintaan untuk setiap huruf
  const debouncedSearch = refDebounced(search, 300)

  // Parameter siap kirim ke BE: nilai kosong dan ALL tidak dikirim
  const params = computed(() => {
    const result = { page: page.value, limit: limit.value }
    const trimmed = debouncedSearch.value.trim()
    if (trimmed) result.search = trimmed
    for (const [key, value] of Object.entries(filters)) {
      if (value !== ALL && value !== '') result[key] = value
    }
    return result
  })

  // Nomor permintaan terakhir. Bila respons lama datang setelah respons baru
  // (misalnya pengguna mengetik cepat), respons lama diabaikan.
  let lastRequest = 0

  async function reload() {
    const current = ++lastRequest
    loading.value = true
    error.value = null

    try {
      const result = await fetcher(params.value)
      if (current !== lastRequest) return
      rows.value = result.rows
      meta.value = result.meta
    } catch (err) {
      if (current === lastRequest) error.value = err
    } finally {
      if (current === lastRequest) loading.value = false
    }
  }

  // Hanya nilai yang berbeda dari bawaan yang ditulis ke URL agar tetap rapi
  function toQuery(value) {
    const query = { ...value }
    if (query.page === 1) delete query.page
    if (query.limit === defaultLimit) delete query.limit
    return Object.fromEntries(Object.entries(query).map(([key, item]) => [key, String(item)]))
  }

  // Pencarian atau filter berubah → kembali ke halaman 1.
  // Watcher ini dibuat lebih dulu sehingga berjalan sebelum watcher params,
  // jadi data hanya dimuat sekali.
  watch([debouncedSearch, () => ({ ...filters })], () => {
    page.value = 1
  }, { deep: true })

  watch(params, (value) => {
    router.replace({ query: toQuery(value) })
    reload()
  }, { deep: true })

  // Tombol Back/Forward browser mengubah URL; salin kembali nilainya ke state
  watch(() => route.query, (query) => {
    page.value = toPositiveInt(query.page, 1)
    limit.value = toPositiveInt(query.limit, defaultLimit)
    if (String(query.search ?? '') !== debouncedSearch.value.trim()) search.value = String(query.search ?? '')
    for (const [key, value] of Object.entries(filterDefaults)) {
      filters[key] = String(query[key] ?? value)
    }
  })

  reload()

  return { rows, meta, loading, error, reload, page, limit, search, filters }
}
