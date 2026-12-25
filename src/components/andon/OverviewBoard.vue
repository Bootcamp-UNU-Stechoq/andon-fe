<script setup>
/*
 * Papan seluruh mesin, dikelompokkan per lini. Dipakai /andon (dashboard) dan
 * /andon/semua (TV). Berlangganan sendiri lewat usePlantOverview, jadi halaman
 * cukup menaruhnya. Urutan mesin tetap (kode), agar letaknya di layar tidak
 * berpindah-pindah saat keadaannya berubah. Di dashboard kartu bisa disaring
 * per keadaan; di TV semua mesin selalu tampil.
 */
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePlantOverview } from '../../composables/usePlantOverview'
import { MACHINE_STATUS } from '../../config/machineStatus'
import { formatJamWib } from '../../utils/date'
import { groupByLine } from '../../utils/overview'
import LoadError from '../LoadError.vue'
import MachineCard from './MachineCard.vue'

const props = defineProps({ size: { type: String, default: 'md' } })

const store = usePlantOverview()
const { rows, counts, loaded, connected, lastUpdatedAt, error } = storeToRefs(store)
const large = computed(() => props.size === 'xl')

const ALL = 'ALL'
const state = ref(ALL)
const stateTabs = computed(() => [
  { value: ALL, label: 'Semua', badge: String(rows.value.length) },
  ...Object.entries(MACHINE_STATUS).map(([value, status]) => {
    const count = counts.value[value] ?? 0
    return { value, label: status.label, icon: status.icon, badge: { label: String(count), color: count ? status.color : 'neutral', variant: count ? 'solid' : 'outline' } }
  })
])
const lines = computed(() => groupByLine(state.value === ALL
  ? rows.value
  : rows.value.filter(row => row.state === state.value)))
</script>

<template>
  <div class="flex flex-col gap-6">
    <LoadError
      v-if="error"
      title="Keadaan mesin gagal dimuat"
      :error="error"
      @retry="store.load"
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
      <div v-if="!large" class="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <UTabs
          v-model="state"
          :items="stateTabs"
          :content="false"
          color="neutral"
          size="sm"
          aria-label="Saring menurut keadaan mesin"
          class="w-max"
          :ui="{ trigger: 'shrink-0' }"
        />
      </div>
      <ul v-else class="flex flex-wrap gap-2" aria-label="Jumlah mesin per keadaan">
        <li v-for="(status, key) in MACHINE_STATUS" :key="key">
          <UBadge
            :label="`${status.label} ${counts[key] ?? 0}`"
            :icon="status.icon"
            :color="counts[key] ? status.color : 'neutral'"
            :variant="counts[key] ? 'subtle' : 'outline'"
            size="xl"
            class="tabular-nums"
          />
        </li>
      </ul>

      <UEmpty
        v-if="!lines.length"
        icon="i-lucide-filter-x"
        :title="`Tidak ada mesin ${MACHINE_STATUS[state]?.label.toLowerCase()}`"
        :actions="[{ label: 'Tampilkan semua', color: 'neutral', variant: 'outline', onClick: () => (state = ALL) }]"
        variant="naked"
      />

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
