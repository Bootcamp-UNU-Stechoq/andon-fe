import { computed, ref } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import * as andonApi from '../api/andon'
import * as workOrdersApi from '../api/workOrders'
import { needsAttention } from '../utils/overview'
import { useAuthStore } from './auth'
import { usePlantOverviewStore } from './plantOverview'

const WAITING_LIMIT = 5

/**
 * Hal yang menunggu keputusan supervisor: mesin bermasalah dan WO yang
 * menunggu persetujuan. Dipakai lencana menu, lonceng di bilah judul, panel
 * samping, dan Beranda, supaya jumlahnya selalu sama.
 *
 * Diperbarui layouts/default.vue tiap menit, saat ada peringatan lini, dan
 * segera setelah aksi WO. Bila papan mesin sedang dibuka (plantOverview),
 * barisnya dipakai langsung sehingga berubah seketika; di halaman lain cukup
 * GET tiap menit agar server tidak menghitung papan untuk setiap pengguna.
 */
export const useAttentionStore = defineStore('attention', () => {
  const auth = useAuthStore()
  const plant = usePlantOverviewStore()
  const { rows: liveRows, loaded: live } = storeToRefs(plant)

  const snapshot = ref([])
  const waiting = ref([]) // paling banyak WAITING_LIMIT WO
  const waitingTotal = ref(0)

  const canApprove = computed(() => auth.can('workorder:approve'))
  const canWatch = computed(() => auth.can('andon:read'))
  // Display hanya menonton; daftar tindakan untuk yang bisa menindak
  const allowed = computed(() => canApprove.value)

  const machines = computed(() => needsAttention(live.value ? liveRows.value : snapshot.value))
  const total = computed(() => machines.value.length + waitingTotal.value)

  async function refresh() {
    if (!allowed.value) {
      snapshot.value = []
      waiting.value = []
      waitingTotal.value = 0
      return
    }
    // Lencana hanya petunjuk: angka lama dibiarkan bila salah satunya gagal
    await Promise.allSettled([
      workOrdersApi.list({ status: 'WAITING_APPROVAL', limit: WAITING_LIMIT }).then(({ rows, meta }) => {
        waiting.value = rows
        waitingTotal.value = meta.total
      }),
      canWatch.value && !live.value
        ? andonApi.overview().then((rows) => { snapshot.value = rows })
        : null
    ])
  }

  return { allowed, machines, waiting, waitingTotal, total, refresh }
})
