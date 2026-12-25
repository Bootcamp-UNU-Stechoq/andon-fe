<script setup>
/*
 * Beranda Supervisor dan Admin (analytics:read + andon:read).
 *
 * Tiga sumber data yang berbeda kesegarannya:
 *   GET /dashboard       produksi hari ini dan tren OEE, dimuat ulang tiap menit
 *   papan mesin          socket, berubah seketika (stores/plantOverview.js)
 *   stores/attention.js  hal yang perlu tindakan (AttentionList)
 * Semua angka dari BE; halaman ini hanya menyusun dan memformat.
 */
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { fetchDashboard } from '../../api/dashboard'
import { normalizeError } from '../../api/errors'
import { usePlantOverview } from '../../composables/usePlantOverview'
import { METRIC_COLORS } from '../../config/seriesColors'
import { getWoStatus, WO_STATUS } from '../../config/workOrder'
import { formatDateOnly, formatJamWib } from '../../utils/date'
import { formatNumber, formatPcs, formatPercent, formatPoints } from '../../utils/format'
import AttentionList from '../AttentionList.vue'
import KpiCard from '../analytics/KpiCard.vue'
import KpiGrid from '../analytics/KpiGrid.vue'
import LoadError from '../LoadError.vue'
import StatusBadge from '../StatusBadge.vue'

// ECharts besar; angka dan daftar tindakan tidak perlu menunggunya
const ChartBase = defineAsyncComponent(() => import('../ChartBase.vue'))

const { rows, loaded: machinesLoaded, error: machinesError } = storeToRefs(usePlantOverview())

const summary = ref(null)
const generatedAt = ref(null)
const loading = ref(false)
const error = ref(null)

async function load() {
  loading.value = true
  try {
    const dashboard = await fetchDashboard()
    summary.value = dashboard.data
    generatedAt.value = dashboard.generatedAt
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
// KPI, WO hari ini, dan tren OEE
// ---------------------------------------------------------------------------

const production = computed(() => summary.value?.production)
const oee = computed(() => summary.value?.oee)
const oeeValue = computed(() => (oee.value?.summary.insufficientData ? null : oee.value?.summary.oee ?? null))

// Ruas bilah mengikuti urutan alur WO; warnanya sama dengan lencana status
const woToday = computed(() => Object.keys(WO_STATUS)
  .map(status => ({ status, ...getWoStatus(status), value: summary.value?.workOrders.today[status] ?? 0 }))
  .filter(item => item.value > 0))
const woTotal = computed(() => woToday.value.reduce((sum, item) => sum + item.value, 0))

const trendOption = computed(() => {
  const series = oee.value?.series ?? []
  const target = oee.value?.summary.target ?? null
  return {
    tooltip: { trigger: 'axis', valueFormatter: value => formatPercent(value) },
    grid: { left: 48, right: 24, bottom: 28, top: 16 },
    xAxis: { type: 'category', boundaryGap: false, data: series.map(row => formatDateOnly(row.productionDate, 'd MMM')) },
    yAxis: { type: 'value', min: 0, max: 1, interval: 0.25, axisLabel: { formatter: value => formatNumber(value * 100) + '%' } },
    series: [{
      name: 'OEE',
      type: 'line',
      color: METRIC_COLORS.oee,
      symbol: 'circle',
      symbolSize: 8,
      lineStyle: { width: 2 },
      areaStyle: { opacity: 0.1 },
      data: series.map(row => row.oee),
      markLine: target === null
        ? undefined
        : { silent: true, symbol: 'none', data: [{ yAxis: target }], label: { position: 'insideStartTop', formatter: `Target ${formatPercent(target)}` }, lineStyle: { type: 'dashed' } }
    }]
  }
})
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <LoadError
      v-if="error"
      title="Ringkasan gagal dimuat"
      :error="error"
      :loading="loading"
      @retry="load"
    />

    <KpiGrid v-if="summary || !error" :loading="!summary">
      <KpiCard
        label="Output hari ini"
        :value="production.actual"
        :target="production.plan"
        target-label="rencana"
        unit="pcs"
        icon="i-lucide-package"
        :to="{ path: '/work-orders', query: { productionDate: summary.date } }"
      />
      <KpiCard
        label="Pencapaian"
        :value="production.achievement"
        :formatter="formatPercent"
        note="output dibanding rencana"
        icon="i-lucide-target"
        to="/analytics/productivity"
      />
      <KpiCard
        label="OK ratio hari ini"
        :value="production.okRatio"
        :formatter="formatPercent"
        :note="`NG ${formatPcs(production.ng)}`"
        icon="i-lucide-badge-check"
        to="/analytics/defects"
      />
      <KpiCard
        label="OEE 7 hari"
        :value="oeeValue"
        :target="oee.summary.target"
        :delta="oee.summary.oeeDelta"
        :formatter="formatPercent"
        :delta-formatter="formatPoints"
        icon="i-lucide-gauge"
        to="/analytics/oee"
      />
    </KpiGrid>

    <div class="grid gap-4 sm:gap-6 xl:grid-cols-3">
      <UCard title="Perlu tindakan" class="xl:col-span-2" :ui="{ body: 'p-0 sm:p-0' }">
        <AttentionList @changed="load" />
      </UCard>

      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold text-highlighted">
              Mesin
            </h2>
            <UButton
              to="/andon"
              label="Papan Andon"
              trailing-icon="i-lucide-arrow-right"
              color="neutral"
              variant="link"
              size="sm"
              class="p-0"
            />
          </div>
        </template>
        <div v-if="!machinesLoaded && !machinesError" class="grid gap-3 p-4 sm:px-6">
          <USkeleton v-for="n in 3" :key="n" class="h-10" />
        </div>
        <p v-else-if="!rows.length" class="p-4 text-sm text-muted sm:px-6">
          Belum ada mesin aktif.
        </p>
        <ul v-else class="divide-y divide-default">
          <li v-for="row in rows" :key="row.machine.id">
            <RouterLink
              :to="`/andon/${row.machine.code}`"
              class="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-elevated/50 focus-visible:bg-elevated/50 focus-visible:outline-none sm:px-6"
            >
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">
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

    <div v-if="summary" class="grid gap-4 sm:gap-6 xl:grid-cols-3">
      <!-- Kepala kartu berisi angka utama, seperti HomeChart di template -->
      <UCard class="xl:col-span-2" :ui="{ body: 'px-0 pt-0 pb-3 sm:px-0 sm:pt-0 sm:pb-3' }">
        <template #header>
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="mb-1.5 text-xs text-muted uppercase">
                OEE harian, 7 hari terakhir
              </h2>
              <p class="text-3xl font-semibold text-highlighted tabular-nums">
                {{ formatPercent(oeeValue) }}
              </p>
            </div>
            <UButton
              to="/analytics/oee"
              label="Rincian"
              trailing-icon="i-lucide-arrow-right"
              color="neutral"
              variant="link"
              size="sm"
              class="p-0"
            />
          </div>
        </template>
        <div v-if="oee.series.length" class="h-60">
          <ChartBase :option="trendOption" height="240px" />
        </div>
        <UEmpty
          v-else
          icon="i-lucide-chart-line"
          title="Belum ada shift yang selesai"
          description="Tren muncul setelah ada shift yang diakhiri dalam 7 hari terakhir."
          variant="naked"
          size="sm"
        />
      </UCard>

      <UCard>
        <template #header>
          <h2 class="mb-1.5 text-xs text-muted uppercase">
            Work order hari ini
          </h2>
          <p class="text-3xl font-semibold text-highlighted tabular-nums">
            {{ formatNumber(woTotal) }}
          </p>
        </template>
        <template v-if="woTotal">
          <div class="mb-4 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            <div
              v-for="item in woToday"
              :key="item.status"
              class="min-w-1"
              :class="item.barClass"
              :style="{ flexGrow: item.value }"
            />
          </div>
          <ul class="-mx-2 flex flex-col">
            <li v-for="item in woToday" :key="item.status">
              <RouterLink
                :to="{ path: '/work-orders', query: { status: item.status, productionDate: summary.date } }"
                class="flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-elevated/50"
              >
                <span class="size-2.5 shrink-0 rounded-full" :class="item.barClass" />
                <span class="flex-1 text-default">{{ item.label }}</span>
                <span class="font-medium text-highlighted tabular-nums">{{ formatNumber(item.value) }}</span>
              </RouterLink>
            </li>
          </ul>
        </template>
        <UEmpty
          v-else
          icon="i-lucide-clipboard-list"
          title="Belum ada work order hari ini"
          :actions="[{ label: 'Lihat semua work order', to: '/work-orders', color: 'neutral', variant: 'outline', size: 'sm' }]"
          variant="naked"
          size="sm"
        />
      </UCard>
    </div>

    <p v-if="generatedAt" class="flex items-center gap-1.5 text-sm text-muted">
      <UIcon name="i-lucide-refresh-cw" class="size-3.5 shrink-0" :class="loading ? 'animate-spin' : ''" />
      Keadaan mesin langsung; angka produksi per {{ formatJamWib(generatedAt) }} WIB, diperbarui tiap menit.
    </p>
  </div>
</template>
