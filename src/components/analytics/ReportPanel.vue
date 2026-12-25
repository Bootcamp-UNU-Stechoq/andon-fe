<script setup>
/*
 * Kerangka halaman laporan analitik: judul, tombol unduh, tab antar laporan,
 * filter bersama, lalu empat keadaan isi laporan. Filter ikut terbawa saat
 * pindah tab (store sharedFilter).
 *
 *   error   → LoadError merah dengan tombol "Coba lagi" (emit retry)
 *   loading → kerangka abu-abu, hanya saat belum ada data sama sekali
 *             (termasuk jeda debounce 400 ms pertama); saat filter berubah,
 *             data lama tetap tampil dan grafik menampilkan animasi memuat
 *   kosong  → UEmpty, tanpa KPI 0 yang menyesatkan
 *   sukses  → slot bawaan
 *
 * Contoh:
 *   <ReportPanel id="oee" title="OEE" v-model:filter="filter" :filter-error="filterError"
 *     :loading="loading" :error="error" :has-data="Boolean(data)" :empty="data?.series.length === 0"
 *     @retry="reload">
 *     <template #actions>…</template>
 *     …isi laporan…
 *   </ReportPanel>
 */
import LoadError from '../LoadError.vue'
import PageNavbar from '../PageNavbar.vue'

defineProps({
  id: { type: String, required: true },
  title: { type: String, required: true },
  filterError: { type: String, default: null },
  groupBy: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  error: { type: Object, default: null },
  hasData: { type: Boolean, default: false },
  empty: { type: Boolean, default: false },
  emptyDescription: { type: String, default: 'Tidak ada shift terkunci pada rentang dan filter ini. Ubah tanggal atau filter.' }
})

defineEmits(['retry'])

const filter = defineModel('filter', { type: Object, required: true })

const REPORTS = [
  { label: 'Produktivitas', icon: 'i-lucide-package', to: '/analytics/productivity' },
  { label: 'Pareto defect', icon: 'i-lucide-octagon-x', to: '/analytics/defects' },
  { label: 'Downtime', icon: 'i-lucide-timer-off', to: '/analytics/downtime' },
  { label: 'OEE', icon: 'i-lucide-gauge', to: '/analytics/oee' }
]
</script>

<template>
  <UDashboardPanel :id="id">
    <template #header>
      <PageNavbar :title="title">
        <slot name="actions" />
      </PageNavbar>

      <UDashboardToolbar>
        <UNavigationMenu
          :items="REPORTS"
          highlight
          aria-label="Laporan"
          class="-mx-1"
          :ui="{ item: 'shrink-0' }"
        />
      </UDashboardToolbar>
    </template>

    <template #body>
      <ReportFilterBar v-model="filter" :error="filterError" :group-by="groupBy" />

      <LoadError
        v-if="error"
        title="Laporan gagal dimuat"
        :error="error"
        @retry="$emit('retry')"
      />

      <div v-else-if="!hasData && !filterError" class="flex flex-col gap-4 sm:gap-6" aria-busy="true">
        <KpiGrid loading />
        <USkeleton class="h-80" />
      </div>

      <UEmpty
        v-else-if="hasData && empty"
        icon="i-lucide-chart-no-axes-column"
        title="Belum ada data"
        :description="emptyDescription"
        variant="naked"
      />

      <slot v-else-if="hasData" />
    </template>
  </UDashboardPanel>
</template>
