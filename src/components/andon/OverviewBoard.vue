<script setup>
/*
 * Papan seluruh mesin, dikelompokkan per lini. Dipakai /andon (dashboard) dan
 * /andon/semua (TV). Berlangganan sendiri lewat usePlantOverview, jadi halaman
 * cukup menaruhnya. Urutan mesin tetap (kode), agar letaknya di layar tidak
 * berpindah-pindah saat keadaannya berubah.
 */
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { usePlantOverview } from '../../composables/usePlantOverview'
import { MACHINE_STATUS } from '../../config/machineStatus'
import { formatJamWib } from '../../utils/date'
import { groupByLine } from '../../utils/overview'
import MachineCard from './MachineCard.vue'

const props = defineProps({ size: { type: String, default: 'md' } })

const store = usePlantOverview()
const { rows, counts, loaded, connected, lastUpdatedAt, error } = storeToRefs(store)
const lines = computed(() => groupByLine(rows.value))
const large = computed(() => props.size === 'xl')
</script>

<template>
  <div class="flex flex-col gap-6">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Keadaan mesin gagal dimuat"
      :description="error.message"
      :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', onClick: store.load }]"
    />
    <UAlert
      v-else-if="loaded && !connected"
      color="warning"
      variant="subtle"
      icon="i-lucide-wifi-off"
      title="Data tidak mutakhir"
      :description="`Pembaruan terakhir ${formatJamWib(lastUpdatedAt)} WIB. Menyambung ulang…`"
    />

    <div v-if="!loaded && !error" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
      <USkeleton v-for="n in 6" :key="n" class="h-52" />
    </div>

    <UEmpty
      v-else-if="loaded && !rows.length"
      icon="i-lucide-monitor-off"
      title="Belum ada mesin aktif"
      description="Mesin ditambahkan admin lewat Masterdata → Mesin."
      variant="naked"
    />

    <template v-else-if="loaded">
      <ul class="flex flex-wrap gap-2" aria-label="Jumlah mesin per keadaan">
        <li v-for="(status, state) in MACHINE_STATUS" :key="state">
          <UBadge
            :label="`${status.label} ${counts[state] ?? 0}`"
            :icon="status.icon"
            :color="counts[state] ? status.color : 'neutral'"
            :variant="counts[state] ? 'subtle' : 'outline'"
            :size="large ? 'xl' : 'lg'"
            class="tabular-nums"
          />
        </li>
      </ul>

      <section v-for="group in lines" :key="group.line" class="flex flex-col gap-3">
        <h2 class="font-semibold text-highlighted" :class="large ? 'text-2xl' : 'text-base'">
          {{ group.line }}
        </h2>
        <div class="grid gap-4" :class="large ? 'md:grid-cols-2 xl:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'">
          <MachineCard
            v-for="row in group.rows"
            :key="row.machine.id"
            :row="row"
            :size="size"
          />
        </div>
      </section>
    </template>
  </div>
</template>
