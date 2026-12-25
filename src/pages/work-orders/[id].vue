<script setup>
/*
 * Detail work order: data WO, riwayat status dari BE, dan tombol aksi yang
 * sama dengan halaman daftar (availableActions + ReasonModal).
 *
 * Pola halaman detail P03: watch pada route.params dengan immediate: true,
 * sehingga berpindah dari /work-orders/1 ke /work-orders/2 memuat data baru.
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import * as workOrdersApi from '../../api/workOrders'
import * as andonApi from '../../api/andon'
import { useAttentionStore } from '../../stores/attention'
import { useAuthStore } from '../../stores/auth'
import { WO_HISTORY_ACTIONS, WO_STATUS, availableActions, getWoStatus } from '../../config/workOrder'
import { formatDateOnly, formatWib } from '../../utils/date'
import { formatNumber } from '../../utils/format'
import ForceFinishModal from '../../components/ForceFinishModal.vue'
import LoadError from '../../components/LoadError.vue'
import PageNavbar from '../../components/PageNavbar.vue'
import ReasonModal from '../../components/ReasonModal.vue'
import WoStatusBadge from '../../components/WoStatusBadge.vue'

definePage({ meta: { title: 'Detail work order', permission: 'workorder:read' } })

const route = useRoute()
const auth = useAuthStore()
const attention = useAttentionStore()
const toast = useToast()

const workOrder = ref(null)
const loading = ref(false)
const error = ref(null)

// Baris papan mesin yang sedang mengerjakan WO ini: sumber output berjalan
// dan sesi untuk tombol "Akhiri paksa". null = tidak berjalan atau tanpa izin.
const running = ref(null)
const finishOpen = ref(false)

async function loadRunning() {
  running.value = null
  if (workOrder.value?.status !== 'IN_PROGRESS' || !auth.can('andon:read')) return
  try {
    const rows = await andonApi.overview()
    running.value = rows.find(row => row.workOrder?.id === workOrder.value?.id) ?? null
  } catch {
    // Pelengkap saja: detail WO tetap tampil tanpa keadaan mesin
  }
}

async function load(id) {
  loading.value = true
  error.value = null
  try {
    workOrder.value = await workOrdersApi.get(id)
    await loadRunning()
  } catch (err) {
    workOrder.value = null
    error.value = err
  } finally {
    loading.value = false
  }
}

watch(() => route.params.id, (id) => {
  if (id) load(id)
}, { immediate: true })

const actions = computed(() => (workOrder.value ? availableActions(workOrder.value.status, auth.can) : []))

const fields = computed(() => {
  const wo = workOrder.value
  if (!wo) return []
  return [
    { label: 'Tanggal produksi', value: formatDateOnly(wo.productionDate, 'EEEE, dd MMMM yyyy') },
    { label: 'Shift', value: wo.shift ? `${wo.shift.name} (${wo.shift.startTime}–${wo.shift.endTime} WIB)` : '-' },
    { label: 'Mesin', value: wo.machine ? `${wo.machine.code} · ${wo.machine.name}` : '-' },
    { label: 'Part', value: wo.item ? `${wo.item.partNumber} · ${wo.item.partName}` : '-' },
    { label: 'Rencana', value: `${formatNumber(wo.plannedQty)} pcs` },
    { label: 'CT rencana', value: `${formatNumber(wo.plannedCtSec, { digits: 1 })} detik` },
    { label: 'Dandori rencana', value: `${formatNumber(wo.plannedDandoriMin ?? 0)} menit` },
    { label: 'Dibuat', value: formatWib(wo.createdAt) }
  ]
})

// Alur normal WO. Ditolak dan dibatalkan keluar dari alur, jadi tidak
// digambar sebagai langkah; keduanya dijelaskan di atas kartu.
const FLOW = ['DRAFT', 'WAITING_APPROVAL', 'APPROVED', 'IN_PROGRESS', 'FINISHED']
const steps = FLOW.map(value => ({ value, title: WO_STATUS[value].label, icon: WO_STATUS[value].icon }))
const inFlow = computed(() => FLOW.includes(workOrder.value?.status))

// Riwayat dari yang terbaru di atas; BE mengirim urut dari yang terlama
const history = computed(() => (workOrder.value?.history ?? []).toReversed().map((entry) => {
  const to = getWoStatus(entry.toStatus)
  return {
    value: entry.id,
    icon: to.icon,
    title: WO_HISTORY_ACTIONS[entry.action] ?? entry.action,
    date: `${formatWib(entry.createdAt)} WIB · ${entry.user?.name ?? 'Sistem'}`,
    transition: entry.fromStatus ? `${getWoStatus(entry.fromStatus).label} → ${to.label}` : to.label,
    reason: entry.reason
  }
}))

// ---------------------------------------------------------------------------
// Aksi
// ---------------------------------------------------------------------------

const busy = ref(false)
const pendingAction = ref(null)
const reasonOpen = ref(false)

function onAction(action) {
  if (action.needsReason) {
    pendingAction.value = action
    reasonOpen.value = true
  } else {
    runAction(action)
  }
}

async function runAction(action, reason) {
  busy.value = true
  try {
    const updated = await workOrdersApi.runAction(workOrder.value.id, action.key, action.needsReason ? reason : undefined)
    reasonOpen.value = false
    attention.refresh()
    toast.add({ title: `${updated.number}: ${getWoStatus(updated.status).label}`, color: 'success', icon: 'i-lucide-check' })
    // Respons aksi tidak membawa riwayat; muat ulang detail agar riwayat ikut bertambah
    await load(updated.id)
  } catch (err) {
    if (err.code === 'INVALID_TRANSITION') load(workOrder.value.id)
    toast.add({ title: 'Aksi ditolak', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="work-order-detail">
    <template #header>
      <PageNavbar :title="workOrder?.number ?? 'Work order'" back="/work-orders" back-label="Kembali ke daftar work order">
        <template v-if="workOrder" #trailing>
          <WoStatusBadge :status="workOrder.status" class="hidden sm:inline-flex" />
        </template>
      </PageNavbar>
    </template>

    <template #body>
      <UEmpty
        v-if="error?.code === 'NOT_FOUND'"
        icon="i-lucide-clipboard-x"
        title="Work order tidak ditemukan"
        :description="error.message"
        :actions="[{ label: 'Ke daftar work order', to: '/work-orders', icon: 'i-lucide-arrow-left' }]"
        variant="naked"
        class="my-auto"
      />
      <LoadError
        v-else-if="error"
        title="Work order gagal dimuat"
        :error="error"
        :loading="loading"
        @retry="load(route.params.id)"
      />

      <div v-else-if="loading && !workOrder" class="flex flex-col gap-4 sm:gap-6" aria-busy="true">
        <USkeleton class="h-24" />
        <div class="grid gap-4 sm:gap-6 xl:grid-cols-3">
          <USkeleton class="h-56 xl:col-span-2" />
          <USkeleton class="h-56" />
        </div>
      </div>

      <template v-else-if="workOrder">
        <!-- Langkah hanya penunjuk posisi, bukan tombol pindah status -->
        <UStepper
          v-if="inFlow"
          :model-value="workOrder.status"
          :items="steps"
          size="sm"
          class="pointer-events-none"
          :ui="{ title: 'hidden sm:block', trigger: 'cursor-default' }"
          aria-label="Alur work order"
          inert
        />
        <UAlert
          v-else
          :color="workOrder.status === 'REJECTED' ? 'error' : 'neutral'"
          variant="subtle"
          :icon="getWoStatus(workOrder.status).icon"
          :title="`Work order ${getWoStatus(workOrder.status).label.toLowerCase()}`"
          :description="workOrder.statusReason ? `Alasan: ${workOrder.statusReason}` : undefined"
        />

        <UAlert
          v-if="running"
          color="success"
          variant="subtle"
          icon="i-lucide-activity"
          :title="`Sedang dikerjakan di ${running.machine.code}: ${formatNumber(running.session.output)} dari ${formatNumber(workOrder.plannedQty)} pcs`"
          :actions="[{ label: 'Buka Andon', to: `/andon/${running.machine.code}`, icon: 'i-lucide-monitor', color: 'neutral', variant: 'outline' }]"
          orientation="horizontal"
        >
          <template #description>
            {{ running.session.operatorName ?? 'Tanpa operator' }} · mulai {{ formatWib(running.session.startedAt, 'dd MMM HH:mm') }} WIB{{ running.session.overdue ? ' · lewat jam shift' : '' }}
            <UProgress
              :model-value="Math.min(running.session.output, workOrder.plannedQty)"
              :max="workOrder.plannedQty"
              color="success"
              size="sm"
              class="mt-2 max-w-md"
              aria-label="Output dibanding rencana"
            />
          </template>
        </UAlert>

        <div class="grid items-start gap-4 sm:gap-6 xl:grid-cols-3">
          <UCard class="xl:col-span-2">
            <!-- Di ponsel statusnya di sini, agar nomor WO di bilah judul tidak terpotong -->
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h2 class="font-semibold text-highlighted">
                  Rincian
                </h2>
                <WoStatusBadge :status="workOrder.status" class="sm:hidden" />
              </div>
            </template>
            <dl class="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <div v-for="field in fields" :key="field.label">
                <dt class="text-sm text-muted">
                  {{ field.label }}
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ field.value }}
                </dd>
              </div>
            </dl>

            <template v-if="actions.length || (running && auth.can('workorder:approve'))" #footer>
              <div class="flex flex-wrap gap-2">
                <UButton
                  v-for="action in actions"
                  :key="action.key"
                  :label="action.label"
                  :icon="action.icon"
                  :variant="action.needsReason ? 'soft' : 'solid'"
                  :color="action.needsReason ? 'error' : 'primary'"
                  :disabled="busy"
                  @click="onAction(action)"
                />
                <UButton
                  v-if="running && auth.can('workorder:approve')"
                  label="Akhiri paksa shift"
                  icon="i-lucide-flag"
                  color="neutral"
                  variant="outline"
                  class="sm:ms-auto"
                  :disabled="busy"
                  @click="finishOpen = true"
                />
              </div>
            </template>
          </UCard>

          <UCard title="Riwayat status">
            <UTimeline
              v-if="history.length"
              :items="history"
              :default-value="history[0].value"
              size="xs"
            >
              <template #description="{ item }">
                <p>{{ item.transition }}</p>
                <p v-if="item.reason" class="mt-1 text-default">
                  “{{ item.reason }}”
                </p>
              </template>
            </UTimeline>
            <p v-else class="text-sm text-muted">
              Belum ada riwayat.
            </p>
          </UCard>
        </div>
      </template>
    </template>
  </UDashboardPanel>

  <ForceFinishModal v-model:open="finishOpen" :row="running" @finished="load(workOrder.id)" />

  <ReasonModal
    v-model:open="reasonOpen"
    :title="`${pendingAction?.label ?? ''} ${workOrder?.number ?? ''}`"
    :confirm-label="pendingAction?.label"
    :loading="busy"
    @confirm="reason => runAction(pendingAction, reason)"
  />
</template>
