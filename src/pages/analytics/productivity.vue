<script setup>
/*
 * Laporan produktivitas: actual dibanding rencana dan OK ratio per hari
 * atau per shift. Hanya shift yang sudah terkunci yang dihitung BE.
 *
 * Klik batang "Aktual" membuka daftar shoot di balik batang itu.
 * Semua angka dan rasio dari BE (GET /reports/productivity); halaman ini
 * hanya memformat.
 */
import { computed, ref, useTemplateRef } from 'vue'
import { productivityCycles } from '../../api/reports'
import { useReport } from '../../composables/useReport'
import { useSharedFilter } from '../../composables/useSharedFilter'
import { downloadChart, exportName, exportToXlsx } from '../../utils/export'
import { formatDateOnly, formatWib } from '../../utils/date'
import { formatNumber, formatPcs, formatPercent } from '../../utils/format'
import { toParams } from '../../utils/reportFilter'

definePage({ meta: { title: 'Produktivitas', permission: 'analytics:read' } })

const { data, loading, error, load, reload } = useReport('productivity')
const { filter, error: filterError } = useSharedFilter(load)
const chart = useTemplateRef('chart')

const summary = computed(() => data.value?.summary ?? null)
const series = computed(() => data.value?.series ?? [])

// Label sumbu x: '1 Okt' per hari, '1 Okt · Pagi' per shift
function periodLabel(row) {
  const date = formatDateOnly(row.productionDate, 'd MMM')
  return row.shiftName ? `${date} · ${row.shiftName}` : date
}

const ACTUAL = 'Aktual'

const chartOption = computed(() => ({
  tooltip: { trigger: 'axis' },
  legend: { top: 0 },
  grid: { left: 56, right: 56, bottom: 32, top: 64 },
  xAxis: { type: 'category', data: series.value.map(periodLabel) },
  yAxis: [
    { type: 'value', name: 'pcs', axisLabel: { formatter: value => formatNumber(value) } },
    { type: 'value', name: 'OK ratio', min: 0, max: 1, axisLabel: { formatter: value => `${formatNumber(value * 100)}%` }, splitLine: { show: false } }
  ],
  series: [
    { name: ACTUAL, type: 'bar', barMaxWidth: 32, itemStyle: { borderRadius: [4, 4, 0, 0] }, data: series.value.map(row => row.actual), tooltip: { valueFormatter: value => formatPcs(value) } },
    { name: 'Rencana', type: 'bar', barMaxWidth: 32, itemStyle: { borderRadius: [4, 4, 0, 0], color: '#a1a1aa' }, data: series.value.map(row => row.plan), tooltip: { valueFormatter: value => formatPcs(value) } },
    // okRatio null (tidak ada output) → garis terputus, bukan 0%
    { name: 'OK ratio', type: 'line', yAxisIndex: 1, data: series.value.map(row => row.okRatio), tooltip: { valueFormatter: value => formatPercent(value) } }
  ]
}))

// ---------------------------------------------------------------------------
// Drill-down: shoot di balik satu batang Aktual
// ---------------------------------------------------------------------------

const drill = ref({ open: false, title: '', fetch: null })

function onChartClick(params) {
  // Hanya batang Aktual yang punya rincian shoot
  if (params.seriesName !== ACTUAL) return
  const row = series.value[params.dataIndex]
  if (!row) return

  const base = {
    ...toParams(filter.value),
    date: row.productionDate,
    ...(row.shiftId ? { shiftId: row.shiftId } : {})
  }
  drill.value = {
    open: true,
    title: `Shoot ${periodLabel(row)}`,
    fetch: ({ page, limit }) => productivityCycles({ ...base, page, limit })
  }
}

const cycleColumns = [
  { accessorKey: 'occurredAt', header: 'Waktu', cell: ({ row }) => formatWib(row.original.occurredAt, 'dd MMM HH:mm:ss') },
  { accessorKey: 'machineCode', header: 'Mesin' },
  { accessorKey: 'shiftName', header: 'Shift' },
  { accessorKey: 'workOrderNumber', header: 'Work order' },
  { accessorKey: 'operatorName', header: 'Operator', cell: ({ row }) => row.original.operatorName ?? '-' },
  // Shoot pertama sesi tidak punya pembanding, jadi CT-nya null
  { accessorKey: 'ctActualSec', header: 'CT (detik)', cell: ({ row }) => formatNumber(row.original.ctActualSec, { digits: 1 }) }
]

// ---------------------------------------------------------------------------
// Ekspor
// ---------------------------------------------------------------------------

function onExportXlsx() {
  exportToXlsx(series.value, [
    { key: 'productionDate', label: 'Tanggal' },
    ...(filter.value.groupBy === 'shift' ? [{ key: 'shiftName', label: 'Shift' }] : []),
    { key: 'plan', label: 'Rencana (pcs)' },
    { key: 'actual', label: 'Aktual (pcs)' },
    { key: 'ng', label: 'NG (pcs)' },
    { key: 'okRatio', label: 'OK ratio', numFmt: '0.0%' }
  ], exportName('produktivitas', filter.value))
}
</script>

<template>
  <ReportPanel
    id="analytics-productivity"
    v-model:filter="filter"
    title="Produktivitas"
    :filter-error="filterError"
    group-by
    :loading="loading"
    :error="error"
    :has-data="Boolean(data)"
    :empty="series.length === 0"
    @retry="reload"
  >
    <template #actions>
      <UButton
        label="PNG"
        aria-label="Unduh grafik PNG"
        :ui="{ label: 'hidden sm:inline' }"
        icon="i-lucide-image-down"
        color="neutral"
        variant="outline"
        :disabled="series.length === 0"
        @click="downloadChart(chart, exportName('produktivitas', filter))"
      />
      <UButton
        label="Excel"
        aria-label="Unduh Excel"
        :ui="{ label: 'hidden sm:inline' }"
        icon="i-lucide-file-spreadsheet"
        color="neutral"
        variant="outline"
        :disabled="series.length === 0"
        @click="onExportXlsx"
      />
    </template>

    <div class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <KpiCard
        label="Aktual"
        target-label="rencana"
        :value="summary.totalActual"
        :target="summary.totalPlan"
        unit="pcs"
        icon="i-lucide-package"
      />
      <KpiCard
        label="Pencapaian rencana"
        :value="summary.achievement"
        :formatter="formatPercent"
        icon="i-lucide-target"
      />
      <KpiCard
        label="NG"
        :value="summary.totalNg"
        unit="pcs"
        icon="i-lucide-octagon-x"
      />
      <KpiCard
        label="OK ratio"
        :value="summary.okRatio"
        :formatter="formatPercent"
        icon="i-lucide-badge-check"
      />
    </div>

    <UPageCard title="Aktual, rencana, dan OK ratio" description="Klik batang Aktual untuk melihat shoot-nya" variant="subtle">
      <ChartBase
        ref="chart"
        :option="chartOption"
        :loading="loading"
        @click="onChartClick"
      />
    </UPageCard>

    <DrilldownSlideover
      v-model:open="drill.open"
      :title="drill.title"
      :columns="cycleColumns"
      :fetch="drill.fetch"
    >
      <template #summary="{ meta }">
        {{ formatNumber(meta.total) }} shoot, NG {{ formatPcs(meta.ngQty) }}
      </template>
    </DrilldownSlideover>
  </ReportPanel>
</template>
