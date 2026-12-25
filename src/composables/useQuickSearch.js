import { computed, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import * as workOrdersApi from '../api/workOrders'
import { filterMenu } from '../config/menu'
import { getWoStatus } from '../config/workOrder'
import { useAuthStore } from '../stores/auth'
import { formatDateOnly } from '../utils/date'

/**
 * Isi palet perintah (⌘K): halaman yang boleh dibuka, aksi cepat, dan work
 * order yang dicari langsung ke BE berdasarkan nomor, mesin, atau part.
 *
 * Contoh:
 *   const { term, groups, loading } = useQuickSearch()
 *   <UDashboardSearch v-model:search-term="term" :groups="groups" :loading="loading" />
 */
export function useQuickSearch() {
  const auth = useAuthStore()
  const term = ref('')
  const debounced = refDebounced(term, 300)
  const orders = ref([])
  const loading = ref(false)
  let seq = 0

  watch(debounced, async (value) => {
    const query = value.trim()
    const current = ++seq
    if (query.length < 2 || !auth.can('workorder:read')) {
      orders.value = []
      loading.value = false
      return
    }
    loading.value = true
    try {
      const { rows } = await workOrdersApi.list({ search: query, limit: 6 })
      if (current === seq) orders.value = rows
    } catch {
      if (current === seq) orders.value = [] // palet tetap bisa dipakai untuk pindah halaman
    } finally {
      if (current === seq) loading.value = false
    }
  })

  const pages = computed(() => filterMenu(auth.can).flatMap(item => item.children
    ? item.children.map(child => ({ label: child.label, prefix: item.label, icon: item.icon, to: child.to }))
    : [{ label: item.label, icon: item.icon, to: item.to }]))

  const actions = computed(() => [
    { label: 'Tambah draft work order', icon: 'i-lucide-plus', to: '/work-orders?action=create', permission: 'workorder:write' },
    { label: 'Bentuk WO dari rencana bulanan', icon: 'i-lucide-calendar-plus', to: '/work-orders?action=generate', permission: 'workorder:write' },
    { label: 'Lihat WO yang menunggu persetujuan', icon: 'i-lucide-clipboard-check', to: '/work-orders?status=WAITING_APPROVAL', permission: 'workorder:approve' },
    { label: 'Buka papan Andon layar penuh', icon: 'i-lucide-monitor', to: '/andon/semua', permission: 'andon:read' }
  ].filter(item => auth.can(item.permission)).map(({ label, icon, to }) => ({ label, icon, to })))

  const groups = computed(() => [
    {
      id: 'work-orders',
      label: 'Work order',
      ignoreFilter: true, // sudah disaring BE
      items: orders.value.map(wo => ({
        label: wo.number,
        suffix: `${wo.machineCode} · ${wo.partNumber} · ${formatDateOnly(wo.productionDate, 'd MMM')} · ${getWoStatus(wo.status).label}`,
        icon: 'i-lucide-clipboard-list',
        to: `/work-orders/${wo.id}`
      }))
    },
    { id: 'pages', label: 'Buka halaman', items: pages.value },
    { id: 'actions', label: 'Aksi cepat', items: actions.value }
  ].filter(group => group.items.length > 0))

  return { term, groups, loading }
}
