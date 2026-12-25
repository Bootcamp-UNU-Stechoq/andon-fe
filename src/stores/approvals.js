import { ref } from 'vue'
import { defineStore } from 'pinia'
import * as workOrdersApi from '../api/workOrders'
import { useAuthStore } from './auth'

/**
 * Jumlah WO yang menunggu persetujuan, untuk lencana di menu.
 * Diperbarui layouts/default.vue tiap menit dan segera setelah aksi WO.
 */
export const useApprovalsStore = defineStore('approvals', () => {
  const waiting = ref(0)

  async function refresh() {
    if (!useAuthStore().can('workorder:approve')) {
      waiting.value = 0
      return
    }
    try {
      // Hanya meta.total yang dipakai, jadi cukup minta satu baris
      const { meta } = await workOrdersApi.list({ status: 'WAITING_APPROVAL', limit: 1 })
      waiting.value = meta.total
    } catch {
      // Lencana hanya petunjuk; angka lama dibiarkan bila gagal
    }
  }

  return { waiting, refresh }
})
