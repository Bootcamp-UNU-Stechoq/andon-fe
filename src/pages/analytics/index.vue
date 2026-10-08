<script setup>
/*
 * Placeholder Production Analytics untuk P10. Laporan sebenarnya dibangun tim.
 *
 * Yang sudah terpasang:
 *   - filter bersama (tanggal, mesin, shift, item, groupBy) tersinkron ke URL
 *     dengan nama parameter yang sama dengan BE
 *   - GET /reports/productivity (tiruan) → KpiCard, ChartBase, tabel
 *   - ekspor xlsx dari data yang sudah dimuat
 *
 * Semua angka dan rasio berasal dari BE. Halaman ini hanya memformat.
 */
import { computed, onMounted, ref } from 'vue'
import * as reportsApi from '../../api/reports'
import { listOptions } from '../../api/lookups'
import { useSharedFilter } from '../../composables/useSharedFilter'
import { exportToXlsx } from '../../utils/export'
import { formatWib } from '../../utils/date'
import { formatNumber, formatPercent } from '../../utils/format'

definePage({ meta: { permission: 'analytics:read' } })

// ---------------------------------------------------------------------------
// Pilihan dropdown
// ---------------------------------------------------------------------------

const machineOptions = ref([])
const shiftOptions = ref([])
const itemOptions = ref([])
const optionsError = ref(null)

const groupByOptions = [
  { label: 'Per hari', value: 'day' },
  { label: 'Per shift', value: 'shift' }
]

onMounted(async () => {
  try {
    // Tiga permintaan dijalankan bersamaan
    const [machines, shifts, items] = await Promise.all([
      listOptions('/machines', row => row.code),
      listOptions('/shifts', row => row.name),
      listOptions('/items', row => `${row.partNumber} · ${row.partName}`)
    ])
    machineOptions.value = machines
    shiftOptions.value = shifts
    itemOptions.value = items
  } catch (error) {
    optionsError.value = error
  }
})

// ---------------------------------------------------------------------------
// Laporan
// ---------------------------------------------------------------------------

const report = ref(null)
const loading = ref(false)
const error = ref(null)

// Nomor permintaan terakhir: respons lama yang datang terlambat diabaikan
let lastRequest = 0

async function loadReport(params) {
  const current = ++lastRequest
  loading.value = true
  error.value = null
  try {
    const result = await reportsApi.productivity(params)
    if (current === lastRequest) report.value = result
  } catch (err) {
    // 400 INVALID_FILTER: filter ditolak BE, pesannya cukup ditampilkan
    if (current === lastRequest) error.value = err
  } finally {
    if (current === lastRequest) loading.value = false
  }
}

const { from, to, machineIds, shiftIds, itemIds, groupBy, params, reset } = useSharedFilter({ onChange: loadReport })

// v-model DateRangeFilter berbentuk { from, to }
const range = computed({
  get: () => ({ from: from.value, to: to.value }),
  set: (value) => {
    from.value = value.from
    to.value = value.to
  }
})

const summary = computed(() => report.value?.summary ?? null)
const series = computed(() => report.value?.series ?? [])

// Label baris: tanggal produksi, ditambah nama shift bila dikelompokkan per shift
function rowLabel(row) {
  const date = formatWib(`${row.productionDate}T12:00:00+07:00`, 'd MMM')
  return row.shiftName ? `${date} ${row.shiftName}` : date
}

// ---------------------------------------------------------------------------
// Grafik dan tabel
// ---------------------------------------------------------------------------

const chartOption = computed(() => ({
  tooltip: { trigger: 'axis' },
  legend: { top: 0 },
  grid: { left: 56, right: 56, bottom: 32, top: 40 },
  xAxis: { type: 'category', data: series.value.map(rowLabel) },
  yAxis: [
    { type: 'value', name: 'pcs', axisLabel: { formatter: value => formatNumber(value) } },
    { type: 'value', name: 'OK ratio', min: 0, max: 1, axisLabel: { formatter: value => formatPercent(value) }, splitLine: { show: false } }
  ],
  series: [
    { name: 'Output', type: 'bar', data: series.value.map(row => row.output), tooltip: { valueFormatter: value => `${formatNumber(value)} pcs` } },
    // Hari tanpa produksi (insufficientData) dikirim BE dengan okRatio null → garis terputus
    { name: 'OK ratio', type: 'line', yAxisIndex: 1, data: series.value.map(row => row.okRatio), tooltip: { valueFormatter: value => formatPercent(value) } }
  ]
}))

const columns = computed(() => [
  { accessorKey: 'productionDate', header: 'Tanggal' },
  ...(groupBy.value === 'shift' ? [{ accessorKey: 'shiftName', header: 'Shift' }] : []),
  { accessorKey: 'planQty', header: 'Rencana (pcs)' },
  { accessorKey: 'output', header: 'Output (pcs)' },
  { accessorKey: 'ngQty', header: 'NG (pcs)' },
  { accessorKey: 'okRatio', header: 'OK ratio' }
])

function onExport() {
  exportToXlsx(series.value, [
    { key: 'productionDate', label: 'Tanggal' },
    ...(groupBy.value === 'shift' ? [{ key: 'shiftName', label: 'Shift' }] : []),
    { key: 'planQty', label: 'Rencana (pcs)' },
    { key: 'output', label: 'Output (pcs)' },
    { key: 'ngQty', label: 'NG (pcs)' },
    // Pecahan dari BE diubah ke persen satu desimal agar mudah dibaca di spreadsheet
    { key: 'okRatio', label: 'OK ratio (%)', format: value => (value === null ? null : Math.round(value * 1000) / 10) }
  ], `produktivitas-${from.value}-sd-${to.value}`)
}
</script>

<template>
  <UDashboardPanel id="analytics">
    <template #header>
      <UDashboardNavbar title="Analitik Produksi">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            label="Ekspor xlsx"
            icon="i-lucide-file-spreadsheet"
            color="neutral"
            variant="outline"
            :disabled="series.length === 0"
            @click="onExport"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <div class="flex flex-wrap items-center gap-2">
            <DateRangeFilter v-model="range" />
            <USelectMenu
              v-model="machineIds"
              :items="machineOptions"
              value-key="value"
              multiple
              placeholder="Semua mesin"
              class="w-40"
            />
            <USelectMenu
              v-model="shiftIds"
              :items="shiftOptions"
              value-key="value"
              multiple
              placeholder="Semua shift"
              class="w-40"
            />
            <USelectMenu
              v-model="itemIds"
              :items="itemOptions"
              value-key="value"
              multiple
              placeholder="Semua item"
              class="w-48"
            />
            <USelect v-model="groupBy" :items="groupByOptions" class="w-32" />
            <UButton
              label="Atur ulang"
              icon="i-lucide-rotate-ccw"
              color="neutral"
              variant="ghost"
              @click="reset"
            />
          </div>
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <UAlert
        v-if="optionsError"
        color="error"
        variant="subtle"
        title="Pilihan filter gagal dimuat"
        :description="optionsError.message"
      />

      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Laporan gagal dimuat"
        :description="error.message"
        :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', onClick: () => loadReport(params) }]"
      />

      <div class="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total output"
          :value="summary?.output ?? null"
          :target="summary?.planQty ?? null"
          unit="pcs"
          icon="i-lucide-package"
        />
        <KpiCard
          label="Pencapaian rencana"
          :value="summary?.achievementRatio ?? null"
          :formatter="formatPercent"
          icon="i-lucide-target"
        />
        <KpiCard
          label="OK ratio"
          :value="summary?.insufficientData ? null : summary?.okRatio ?? null"
          :formatter="formatPercent"
          icon="i-lucide-badge-check"
        />
      </div>

      <UPageCard title="Output dan OK ratio" variant="subtle">
        <ChartBase :option="chartOption" :loading="loading" />
      </UPageCard>

      <UTable
        :data="series"
        :columns="columns"
        :loading="loading"
        class="shrink-0"
      >
        <template #productionDate-cell="{ row }">
          {{ rowLabel({ productionDate: row.original.productionDate }) }}
        </template>
        <template #planQty-cell="{ row }">
          {{ formatNumber(row.original.planQty) }}
        </template>
        <template #output-cell="{ row }">
          {{ formatNumber(row.original.output) }}
        </template>
        <template #ngQty-cell="{ row }">
          {{ formatNumber(row.original.ngQty) }}
        </template>
        <template #okRatio-cell="{ row }">
          {{ formatPercent(row.original.okRatio, { insufficientData: row.original.insufficientData }) }}
        </template>
      </UTable>

      <UPageCard title="Parameter yang dikirim ke API" description="Sama dengan query URL halaman ini" variant="subtle">
        <pre class="overflow-x-auto text-xs">{{ JSON.stringify(params, null, 2) }}</pre>
      </UPageCard>
    </template>
  </UDashboardPanel>
</template>
