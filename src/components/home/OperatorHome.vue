<script setup>
// Beranda Operator: shift yang masih berjalan dan WO yang siap dikerjakan di
// mesinnya. BE sudah menyaring per mesin; pekerjaannya sendiri di Playground.
import { onMounted, ref } from 'vue'
import { normalizeError } from '../../api/errors'
import * as shiftSessionsApi from '../../api/shiftSessions'
import * as workOrdersApi from '../../api/workOrders'
import { formatDateOnly, formatWib } from '../../utils/date'
import { formatNumber, formatPcs } from '../../utils/format'
import StatusBadge from '../StatusBadge.vue'

const sessions = ref([])
const orders = ref([])
const loading = ref(true)
const error = ref(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    const [open, approved] = await Promise.all([
      shiftSessionsApi.listOpen(),
      workOrdersApi.list({ status: 'APPROVED', limit: 10 })
    ])
    sessions.value = open.rows
    orders.value = approved.rows
  } catch (err) {
    error.value = normalizeError(err)
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="flex max-w-3xl flex-col gap-6">
    <UButton
      to="/playground"
      :label="sessions.length ? 'Lanjutkan shift' : 'Buka Operator Playground'"
      icon="i-lucide-hand"
      size="xl"
      class="min-h-16 justify-center text-lg"
    />

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Data gagal dimuat"
      :description="error.message"
      :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', onClick: load }]"
    />
    <USkeleton v-else-if="loading" class="h-40" />

    <template v-else>
      <UCard v-for="session in sessions" :key="session.id">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="font-semibold text-highlighted">
              {{ session.workOrder?.machineCode }} · {{ session.workOrder?.number }}
            </p>
            <p class="text-sm text-muted">
              Mulai {{ formatWib(session.startedAt, 'dd MMM HH:mm') }} WIB · output {{ formatNumber(session.output) }} dari {{ formatPcs(session.workOrder?.plannedQty) }}
            </p>
          </div>
          <StatusBadge :state="session.state" :since="session.stateSince" />
        </div>
      </UCard>

      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <h2 class="font-semibold text-highlighted">
            Work order siap dikerjakan
          </h2>
        </template>
        <p v-if="!orders.length" class="p-4 text-muted sm:px-6">
          Belum ada work order disetujui untuk mesin Anda.
        </p>
        <ul v-else class="divide-y divide-default">
          <li v-for="wo in orders" :key="wo.id" class="px-4 py-3 sm:px-6">
            <ULink :to="`/work-orders/${wo.id}`" class="font-medium text-highlighted tabular-nums">
              {{ wo.number }}
            </ULink>
            <p class="text-sm text-muted">
              {{ formatDateOnly(wo.productionDate, 'd MMM') }} · {{ wo.shiftName }} · {{ wo.machineCode }} · {{ wo.partNumber }} · {{ formatPcs(wo.plannedQty) }}
            </p>
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
