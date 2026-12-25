<script setup>
/*
 * Kartu angka KPI, diadaptasi dari HomeStats template
 * (docs/referensi-template/HomeStats.vue).
 *
 * Semua angka berasal dari BE; kartu ini hanya memformat dan tidak
 * menghitung apa pun. `delta` adalah perubahan dibanding periode
 * sebelumnya, juga dari BE. Delta null ditampilkan tanpa panah.
 *
 * Dipakai di dalam <KpiGrid>, yang merapatkan kartu menjadi satu bilah di
 * layar lebar seperti template.
 *
 * Contoh:
 *   <KpiCard label="Output" :value="1200" unit="pcs" :target="1500" />
 *   <KpiCard label="OK ratio" :value="0.981" :delta="0.012" :formatter="formatPercent" :delta-formatter="formatPoints" />
 *   <KpiCard label="Downtime" :value="1500" :delta="-300" :higher-is-better="false" :formatter="formatDuration" />
 */
import { computed } from 'vue'
import { formatNumber } from '../../utils/format'

const props = defineProps({
  label: { type: String, required: true },
  value: { type: Number, default: null },
  unit: { type: String, default: '' },
  // Target atau rencana, hanya ditampilkan sebagai teks pembanding
  target: { type: Number, default: null },
  targetLabel: { type: String, default: 'target' },
  // Keterangan bebas di baris bawah, misalnya 'NG 12 pcs'
  note: { type: String, default: '' },
  delta: { type: Number, default: null },
  icon: { type: String, default: null },
  // Untuk cycle time dan downtime, angka turun justru lebih baik
  higherIsBetter: { type: Boolean, default: true },
  // Cara menampilkan angka; bawaannya pemisah ribuan tanpa desimal
  formatter: { type: Function, default: value => formatNumber(value) },
  deltaFormatter: { type: Function, default: null },
  // Halaman rinciannya; seluruh kartu menjadi tautan
  to: { type: [String, Object], default: undefined },
  // 'md' untuk dashboard, 'xl' untuk layar kiosk (angka ≥ 48 px)
  size: { type: String, default: 'md' }
})

// Nama kelas ditulis lengkap agar dikenali Tailwind
const VALUE_CLASS = {
  md: 'text-xl sm:text-2xl',
  xl: 'text-6xl'
}

// Indikator arah dari delta: naik, turun, atau tetap. Teks selalu ada,
// tidak hanya warna hijau/merah.
const direction = computed(() => {
  if (props.delta === null || props.delta === undefined) return null

  const format = props.deltaFormatter ?? props.formatter
  const text = format(Math.abs(props.delta))
  if (props.delta === 0) return { icon: 'i-lucide-equal', color: 'neutral', text: 'tetap' }

  const up = props.delta > 0
  return {
    icon: up ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down',
    color: up === props.higherIsBetter ? 'success' : 'error',
    text: `${up ? 'naik' : 'turun'} ${text}`
  }
})
</script>

<template>
  <UPageCard
    :icon="icon ?? undefined"
    :title="label"
    :to="to"
    variant="subtle"
    class="lg:rounded-none lg:first:rounded-l-lg lg:last:rounded-r-lg hover:z-1"
    :ui="{
      container: 'gap-y-1.5 p-3 sm:p-4 content-start',
      wrapper: 'flex-none items-start',
      leading: 'hidden sm:inline-flex p-2.5 rounded-full bg-primary/10 ring ring-inset ring-primary/25',
      title: 'font-normal text-muted text-xs uppercase'
    }"
  >
    <div class="flex flex-wrap items-baseline gap-2">
      <!-- formatter mengembalikan '-' untuk null tetapi tetap menampilkan 0 -->
      <span class="font-semibold tabular-nums text-highlighted" :class="VALUE_CLASS[size]">
        {{ formatter(value) }}
      </span>
      <span v-if="unit" class="text-muted">{{ unit }}</span>
    </div>

    <div v-if="direction || target !== null || note" class="flex flex-wrap items-center gap-2">
      <UBadge
        v-if="direction"
        :color="direction.color"
        :icon="direction.icon"
        :label="direction.text"
        variant="subtle"
      />
      <span v-if="target !== null" class="text-xs text-muted sm:text-sm">{{ targetLabel }} {{ formatter(target) }} {{ unit }}</span>
      <span v-if="note" class="text-xs text-muted sm:text-sm">{{ note }}</span>
    </div>
  </UPageCard>
</template>
