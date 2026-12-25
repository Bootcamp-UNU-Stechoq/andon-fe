<script setup>
/*
 * Satu mesin di papan Andon: keadaan, WO, output, dan OEE berjalan.
 * Seluruh kartu adalah tautan ke layar mesinnya. Data satu baris
 * GET /andon/overview, tanpa hitungan di FE.
 *
 * Contoh:
 *   <MachineCard :row="row" />
 *   <MachineCard :row="row" size="xl" />   untuk TV
 */
import { computed } from 'vue'
import { getMachineStatus } from '../../config/machineStatus'
import { formatDuration, formatNumber, formatPercent } from '../../utils/format'
import StatusBadge from '../StatusBadge.vue'

const props = defineProps({
  row: { type: Object, required: true },
  size: { type: String, default: 'md' }
})

const status = computed(() => getMachineStatus(props.row.state))
const large = computed(() => props.size === 'xl')

// Bilah memakai pcs langsung; output bisa melebihi rencana, jadi dibatasi
const progress = computed(() => {
  const planned = props.row.workOrder?.plannedQty
  return planned ? { value: Math.min(props.row.session?.output ?? 0, planned), max: planned } : null
})
const insufficient = computed(() => ({ insufficientData: props.row.kpi?.insufficientData }))
</script>

<template>
  <UPageCard
    :to="`/andon/${row.machine.code}`"
    variant="subtle"
    :highlight="row.state === 'STOP'"
    highlight-color="error"
    :class="status.panelClass"
    :ui="{ container: 'flex flex-1 flex-col gap-3 p-4 sm:p-4' }"
    :aria-label="`Andon ${row.machine.code}`"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="font-bold text-highlighted" :class="large ? 'text-3xl' : 'text-lg'">
          {{ row.machine.code }}
        </p>
        <p class="truncate text-muted" :class="large ? 'text-lg' : 'text-sm'">
          {{ row.machine.name }}
        </p>
      </div>
      <StatusBadge :state="row.state" :since="row.session ? row.since : null" :size="large ? 'xl' : 'md'" />
    </div>

    <p v-if="row.abnormality" class="flex items-center gap-2 font-semibold text-error" :class="large ? 'text-2xl' : 'text-sm'">
      <UIcon name="i-lucide-triangle-alert" class="shrink-0" :class="large ? 'size-7' : 'size-4'" />
      <span class="truncate">{{ row.abnormality.name }}</span>
    </p>

    <template v-if="row.session && row.workOrder">
      <div>
        <div class="flex items-baseline justify-between gap-2">
          <span class="font-semibold text-highlighted tabular-nums" :class="large ? 'text-5xl' : 'text-2xl'">
            {{ formatNumber(row.session.output) }}
          </span>
          <span class="text-muted tabular-nums" :class="large ? 'text-lg' : 'text-sm'">dari {{ formatNumber(row.workOrder.plannedQty) }} pcs</span>
        </div>
        <UProgress
          v-if="progress"
          :model-value="progress.value"
          :max="progress.max"
          size="sm"
          class="mt-1"
          :aria-label="`Output ${row.machine.code}`"
        />
      </div>

      <dl class="grid grid-cols-3 gap-2" :class="large ? 'text-lg' : 'text-sm'">
        <div>
          <dt class="text-muted">
            OEE
          </dt>
          <dd class="font-medium text-highlighted tabular-nums">
            {{ formatPercent(row.kpi?.oee, insufficient) }}
          </dd>
        </div>
        <div>
          <dt class="text-muted">
            Downtime
          </dt>
          <dd class="font-medium text-highlighted tabular-nums">
            {{ formatDuration(row.kpi?.downtimeSec) }}
          </dd>
        </div>
        <div>
          <dt class="text-muted">
            NG
          </dt>
          <dd class="font-medium text-highlighted tabular-nums">
            {{ formatNumber(row.session.ng) }}
          </dd>
        </div>
      </dl>

      <p class="mt-auto truncate text-muted" :class="large ? 'text-lg' : 'text-sm'">
        {{ row.workOrder.partNumber }} · {{ row.session.operatorName ?? 'Tanpa operator' }} · {{ row.session.shiftName }}
      </p>

      <div v-if="row.session.overdue || !row.isConnected" class="flex flex-wrap gap-2">
        <UBadge
          v-if="row.session.overdue"
          label="Lewat jam shift"
          icon="i-lucide-alarm-clock-off"
          color="warning"
          variant="subtle"
        />
        <UBadge
          v-if="!row.isConnected"
          label="Playground terputus"
          icon="i-lucide-unplug"
          color="neutral"
          variant="subtle"
        />
      </div>
    </template>
    <p v-else class="text-muted" :class="large ? 'text-lg' : 'text-sm'">
      Tidak ada shift berjalan
    </p>
  </UPageCard>
</template>
