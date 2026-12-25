<script setup>
/*
 * Beranda Supervisor dan Admin (analytics:read + andon:read).
 *
 * Tiga sumber data yang berbeda kesegarannya:
 *   GET /dashboard       produksi hari ini dan tren OEE, dimuat ulang tiap menit
 *   papan mesin          socket, berubah seketika (stores/plantOverview.js)
 *   GET /work-orders     WO yang menunggu persetujuan
 * Semua angka dari BE; halaman ini hanya menyusun dan memformat.
 */
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { fetchDashboard } from '../../api/dashboard'
import { normalizeError } from '../../api/errors'
import * as workOrdersApi from '../../api/workOrders'
import { usePlantOverview } from '../../composables/usePlantOverview'
import { getWoStatus, WO_STATUS } from '../../config/workOrder'
import { useApprovalsStore } from '../../stores/approvals'
import { useAuthStore } from '../../stores/auth'
import { formatDateOnly, formatJamWib } from '../../utils/date'
import { formatNumber, formatPcs, formatPercent, formatPoints } from '../../utils/format'
import { needsAttention } from '../../utils/overview'
import KpiCard from '../analytics/KpiCard.vue'
import ForceFinishModal from '../ForceFinishModal.vue'
import StatusBadge from '../StatusBadge.vue'

const APPROVAL_LIMIT = 5

// ECharts besar; angka dan daftar tindakan tidak perlu menunggunya
const ChartBase = defineAsyncComponent(() => import('../ChartBase.vue'))

const auth = useAuthStore()
const approvals = useApprovalsStore()
const toast = useToast()
const plant = usePlantOverview()
const { rows, loaded: machinesLoaded, error: machinesError } = storeToRefs(plant)

const summary = ref(null)
const generatedAt = ref(null)
const waiting = ref([])
const loading = ref(false)
const error = ref(null)

async function load() {
  loading.value = true
  try {
    const [dashboard, orders] = await Promise.all([
      fetchDashboard(),
      auth.can('workorder:approve')
        ? workOrdersApi.list({ status: 'WAITING_APPROVAL', limit: APPROVAL_LIMIT })
        : { rows: [] }
    ])
    summary.value = dashboard.data
    generatedAt.value = dashboard.generatedAt
    waiting.value = orders.rows
    approvals.waiting = dashboard.data.workOrders.waitingApproval
    error.value = null
  } catch (err) {
    error.value = normalizeError(err)
  } finally {
    loading.value = false
  }
}

const visibility = useDocumentVisibility()
onMounted(load)
useIntervalFn(() => {
  if (visibility.value === 'visible') load()
}, 60_000)

// ---------------------------------------------------------------------------
// Perlu tindakan
// ---------------------------------------------------------------------------

const attention = computed(() => needsAttention(rows.value))
const REASON = {
  stop: { icon: 'i-lucide-octagon-x', class: 'text-error' },
  overdue: { icon: 'i-lucide-alarm-clock-off', class: 'text-warning' },
  offline: { icon: 'i-lucide-unplug', class: 'text-muted' }
}

function reasonText({ row, reason }) {
  if (reason === 'stop') return `${row.abnormality?.name ?? 'Abnormality'} sejak ${formatJamWib(row.since)} WIB`
  if (reason === 'overdue') return `Lewat jam shift, belum diakhiri ${row.session.operatorName ?? 'operator'}`
  return row.lastSeenAt ? `Playground terputus sejak ${formatJamWib(row.lastSeenAt)} WIB` : 'Playground tidak tersambung'
}

const finishRow = ref(null)
const finishOpen = ref(false)

function openFinish(row) {
  finishRow.value = row
  finishOpen.value = true
}

const approvingId = ref(null)

async function approve(wo) {
  approvingId.value = wo.id
  try {
    const updated = await workOrdersApi.runAction(wo.id, 'approve')
    toast.add({ title: `${updated.number}: ${getWoStatus(updated.status).label}`, color: 'success', icon: 'i-lucide-check' })
  } catch (err) {
    toast.add({ title: 'Aksi ditolak', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    approvingId.value = null
    load()
  }
}

// ---------------------------------------------------------------------------
// KPI, WO hari ini, dan tren OEE
// ---------------------------------------------------------------------------

const production = computed(() => summary.value?.production)
const oee = computed(() => summary.value?.oee)
const oeeValue = computed(() => (oee.value?.summary.insufficientData ? null : oee.value?.summary.oee ?? null))

const woToday = computed(() => Object.keys(WO_STATUS)
  .map(status => ({ status, count: summary.value?.workOrders.today[status] ?? 0, ...getWoStatus(status) }))
  .filter(item => item.count > 0))

const trendOption = computed(() => {
  const series = oee.value?.series ?? []
  const target = oee.value?.summary.target ?? null
  return {
    tooltip: { trigger: 'axis', valueFormatter: value => formatPercent(value) },
    grid: { left: 48, right: 16, bottom: 28, top: 16 },
    xAxis: { type: 'category', data: series.map(row => formatDateOnly(row.productionDate, 'd MMM')) },
    yAxis: { type: 'value', min: 0, max: 1, interval: 0.25, axisLabel: { formatter: value => formatNumber(value * 100) + '%' } },
    series: [{
      name: 'OEE',
      type: 'line',
      symbol: 'circle',
      symbolSize: 8,
      lineStyle: { width: 2 },
      data: series.map(row => row.oee),
      markLine: target === null
        ? undefined
        : { silent: true, symbol: 'none', data: [{ yAxis: target }], label: { position: 'insideStartTop', formatter: `Target ${formatPercent(target)}` }, lineStyle: { type: 'dashed' } }
    }]
  }
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Ringkasan gagal dimuat"
      :description="error.message"
      :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', loading, onClick: load }]"
    />

    <!-- KPI -->
    <div v-if="summary" class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <KpiCard
        label="Output hari ini"
        :value="production.actual"
        :target="production.plan"
        target-label="rencana"
        unit="pcs"
        icon="i-lucide-package"
      />
      <KpiCard
        label="Pencapaian"
        :value="production.achievement"
        :formatter="formatPercent"
        icon="i-lucide-target"
      />
      <KpiCard
        label="OK ratio hari ini"
        :value="production.okRatio"
        :formatter="formatPercent"
        :note="`NG ${formatPcs(production.ng)}`"
        icon="i-lucide-badge-check"
      />
      <KpiCard
        label="OEE 7 hari"
        :value="oeeValue"
        :target="oee.summary.target"
        :delta="oee.summary.oeeDelta"
        :formatter="formatPercent"
        :delta-formatter="formatPoints"
        icon="i-lucide-gauge"
      />
    </div>
    <div v-else-if="!error" class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-busy="true">
      <USkeleton v-for="n in 4" :key="n" class="h-28" />
    </div>

    <div class="grid gap-6 xl:grid-cols-3">
      <!-- Perlu tindakan -->
      <UCard class="xl:col-span-2" :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <h2 class="font-semibold text-highlighted">
            Perlu tindakan
          </h2>
        </template>

        <div v-if="!machinesLoaded && !machinesError" class="p-4 sm:px-6">
          <USkeleton class="h-24" />
        </div>
        <p v-else-if="machinesError" class="p-4 text-sm text-error">
          Keadaan mesin gagal dimuat: {{ machinesError.message }}
        </p>
        <p v-else-if="!attention.length && !waiting.length" class="flex items-center gap-2 p-4 text-muted sm:px-6">
          <UIcon name="i-lucide-circle-check" class="size-5 shrink-0 text-success" />
          Tidak ada. Semua mesin yang berjalan normal dan tidak ada WO yang menunggu.
        </p>

        <ul v-else class="divide-y divide-default">
          <li v-for="item in attention" :key="item.row.machine.id" class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
            <UIcon :name="REASON[item.reason].icon" class="size-5 shrink-0" :class="REASON[item.reason].class" />
            <div class="min-w-0 flex-1 basis-48">
              <p class="font-medium text-highlighted">
                {{ item.row.machine.code }} · {{ item.row.machine.name }}
              </p>
              <p class="text-sm text-muted">
                {{ reasonText(item) }}
              </p>
            </div>
            <div class="flex gap-2">
              <UButton
                v-if="item.reason !== 'stop' && item.row.session && auth.can('workorder:approve')"
                label="Akhiri paksa"
                size="sm"
                color="error"
                variant="soft"
                @click="openFinish(item.row)"
              />
              <UButton
                :to="`/andon/${item.row.machine.code}`"
                label="Lihat"
                size="sm"
                color="neutral"
                variant="outline"
                :aria-label="`Lihat Andon ${item.row.machine.code}`"
              />
            </div>
          </li>

          <li v-for="wo in waiting" :key="`wo-${wo.id}`" class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
            <UIcon name="i-lucide-clipboard-check" class="size-5 shrink-0 text-warning" />
            <div class="min-w-0 flex-1 basis-48">
              <ULink :to="`/work-orders/${wo.id}`" class="font-medium text-highlighted tabular-nums">
                {{ wo.number }}
              </ULink>
              <p class="text-sm text-muted">
                Menunggu persetujuan · {{ wo.machineCode }} · {{ wo.partNumber }} · {{ formatPcs(wo.plannedQty) }} · {{ formatDateOnly(wo.productionDate, 'd MMM') }}
              </p>
            </div>
            <UButton
              label="Setujui"
              size="sm"
              variant="soft"
              :loading="approvingId === wo.id"
              :disabled="approvingId !== null"
              @click="approve(wo)"
            />
          </li>
        </ul>

        <template v-if="approvals.waiting > waiting.length" #footer>
          <ULink to="/work-orders?status=WAITING_APPROVAL" class="text-sm font-medium text-primary">
            Lihat semua {{ approvals.waiting }} WO yang menunggu persetujuan
          </ULink>
        </template>
      </UCard>

      <!-- Keadaan mesin -->
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              Mesin
            </h2>
            <ULink to="/andon" class="text-sm font-medium text-primary">
              Buka papan Andon
            </ULink>
          </div>
        </template>
        <div v-if="!machinesLoaded && !machinesError" class="p-4 sm:px-6">
          <USkeleton class="h-24" />
        </div>
        <ul v-else class="divide-y divide-default">
          <li v-for="row in rows" :key="row.machine.id">
            <RouterLink :to="`/andon/${row.machine.code}`" class="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 hover:bg-elevated/50">
              <div class="min-w-0">
                <p class="font-medium text-highlighted">
                  {{ row.machine.code }}
                </p>
                <p class="truncate text-sm text-muted tabular-nums">
                  {{ row.session ? `${formatNumber(row.session.output)} / ${formatNumber(row.workOrder?.plannedQty)} pcs` : row.machine.name }}
                </p>
              </div>
              <StatusBadge :state="row.state" />
            </RouterLink>
          </li>
        </ul>
      </UCard>
    </div>

    <div v-if="summary" class="grid gap-6 xl:grid-cols-3">
      <UCard class="xl:col-span-2">
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              OEE harian, 7 hari terakhir
            </h2>
            <ULink to="/analytics/oee" class="text-sm font-medium text-primary">
              Rincian
            </ULink>
          </div>
        </template>
        <div v-if="oee.series.length" class="h-55">
          <ChartBase :option="trendOption" height="220px" />
        </div>
        <p v-else class="text-muted">
          Belum ada shift yang selesai dalam 7 hari terakhir.
        </p>
      </UCard>

      <UCard>
        <template #header>
          <h2 class="font-semibold text-highlighted">
            Work order hari ini
          </h2>
        </template>
        <ul v-if="woToday.length" class="flex flex-col gap-2">
          <li v-for="item in woToday" :key="item.status">
            <RouterLink
              :to="{ path: '/work-orders', query: { status: item.status, productionDate: summary.date } }"
              class="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-elevated"
            >
              <UBadge :label="item.label" :color="item.color" variant="subtle" />
              <span class="font-semibold text-highlighted tabular-nums">{{ formatNumber(item.count) }}</span>
            </RouterLink>
          </li>
        </ul>
        <p v-else class="text-muted">
          Belum ada work order untuk hari ini.
        </p>
      </UCard>
    </div>

    <p v-if="generatedAt" class="text-sm text-muted">
      Keadaan mesin langsung; angka produksi per {{ formatJamWib(generatedAt) }} WIB, diperbarui tiap menit.
    </p>

    <ForceFinishModal v-model:open="finishOpen" :row="finishRow" @finished="load" />
  </div>
</template>
