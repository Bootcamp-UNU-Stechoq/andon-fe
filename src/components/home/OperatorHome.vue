<script setup>
// Beranda Operator: shift yang masih berjalan dan WO yang siap dikerjakan di
// mesinnya. BE sudah menyaring per mesin; pekerjaannya sendiri di Playground.
import { onMounted, ref } from 'vue'
import { normalizeError } from '../../api/errors'
import * as shiftSessionsApi from '../../api/shiftSessions'
import * as workOrdersApi from '../../api/workOrders'
import { formatDateOnly, formatWib } from '../../utils/date'
import { formatNumber, formatPcs } from '../../utils/format'
import LoadError from '../LoadError.vue'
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
  <div class="mx-auto flex w-full max-w-3xl flex-col gap-4 sm:gap-6">
    <LoadError
      v-if="error"
      title="Data gagal dimuat"
      :error="error"
      :loading="loading"
      @retry="load"
    />
    <template v-else-if="loading">
      <USkeleton class="h-40" />
      <USkeleton class="h-64" />
    </template>

    <template v-else>
      <UPageCard
        v-for="session in sessions"
        :key="session.id"
        :title="`${session.workOrder?.machineCode} · ${session.workOrder?.partNumber}`"
        :description="`${session.workOrder?.number} · mulai ${formatWib(session.startedAt, 'dd MMM HH:mm')} WIB`"
        highlight
        variant="subtle"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm text-muted">
            <span class="text-3xl font-semibold text-highlighted tabular-nums">{{ formatNumber(session.output) }}</span>
            dari {{ formatPcs(session.workOrder?.plannedQty) }}
          </p>
          <StatusBadge :state="session.state" :since="session.stateSince" size="lg" />
        </div>
        <UProgress
          :model-value="Math.min(session.output, session.workOrder?.plannedQty ?? 0)"
          :max="session.workOrder?.plannedQty || 1"
          :aria-label="`Output ${session.workOrder?.machineCode}`"
        />
        <UButton
          to="/playground"
          label="Lanjutkan shift"
          icon="i-lucide-play"
          size="xl"
          block
          class="min-h-14 text-lg"
        />
      </UPageCard>

      <UPageCard
        v-if="!sessions.length"
        title="Tidak ada shift berjalan"
        :description="orders.length ? 'Pilih work order di Playground untuk memulai shift.' : 'Tunggu supervisor menyetujui work order untuk mesin Anda.'"
        icon="i-lucide-hand"
        variant="subtle"
      >
        <UButton
          to="/playground"
          label="Buka Operator Playground"
          icon="i-lucide-hand"
          size="xl"
          block
          class="min-h-14 text-lg"
        />
      </UPageCard>

      <UCard title="Work order siap dikerjakan" :ui="{ body: 'p-0 sm:p-0' }">
        <UEmpty
          v-if="!orders.length"
          icon="i-lucide-clipboard-list"
          title="Belum ada work order disetujui"
          description="Work order untuk mesin Anda tampil di sini setelah disetujui supervisor."
          variant="naked"
          size="sm"
        />
        <ul v-else class="divide-y divide-default">
          <li v-for="wo in orders" :key="wo.id">
            <RouterLink
              :to="`/work-orders/${wo.id}`"
              class="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-elevated/50 sm:px-6"
            >
              <div class="min-w-0">
                <p class="font-medium text-highlighted">
                  {{ wo.machineCode }} · {{ wo.partNumber }}
                </p>
                <p class="text-sm text-muted tabular-nums">
                  {{ formatDateOnly(wo.productionDate, 'd MMM') }} · {{ wo.shiftName }} · {{ formatPcs(wo.plannedQty) }} · {{ wo.number }}
                </p>
              </div>
              <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-dimmed" />
            </RouterLink>
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
