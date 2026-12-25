<script setup>
/*
 * Daftar "Perlu tindakan": mesin yang berhenti, shift yang lupa ditutup,
 * Playground yang terputus, dan WO yang menunggu persetujuan, masing-masing
 * dengan tombol tindakannya. Dipakai Beranda dan panel samping lonceng.
 *
 * Selama tampil, daftar berlangganan papan mesin sehingga berubah seketika.
 */
import { onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import * as workOrdersApi from '../api/workOrders'
import { usePlantOverview } from '../composables/usePlantOverview'
import { getWoStatus } from '../config/workOrder'
import { useAttentionStore } from '../stores/attention'
import { useAuthStore } from '../stores/auth'
import { formatDateOnly, formatJamWib } from '../utils/date'
import { formatPcs } from '../utils/format'
import ForceFinishModal from './ForceFinishModal.vue'
import LoadError from './LoadError.vue'

const emit = defineEmits(['changed'])

const auth = useAuthStore()
const toast = useToast()
const attention = useAttentionStore()
const plant = usePlantOverview()
const { loaded, error } = storeToRefs(plant)

onMounted(attention.refresh)

const REASON = {
  stop: { icon: 'i-lucide-octagon-x', class: 'bg-error/10 text-error' },
  overdue: { icon: 'i-lucide-alarm-clock-off', class: 'bg-warning/10 text-warning' },
  offline: { icon: 'i-lucide-unplug', class: 'bg-elevated text-muted' }
}

function reasonText({ row, reason }) {
  if (reason === 'stop') return `${row.abnormality?.name ?? 'Abnormality'} sejak ${formatJamWib(row.since)} WIB`
  if (reason === 'overdue') return `Lewat jam shift, belum diakhiri ${row.session.operatorName ?? 'operator'}`
  return row.lastSeenAt ? `Playground terputus sejak ${formatJamWib(row.lastSeenAt)} WIB` : 'Playground tidak tersambung'
}

function changed() {
  attention.refresh()
  emit('changed')
}

const finishRow = ref(null)
const finishOpen = ref(false)

function openFinish(row) {
  finishRow.value = row
  finishOpen.value = true
}

const approvingId = ref(null)

async function approve(wo) {
  approvingId.value = wo.id
  try {
    const updated = await workOrdersApi.runAction(wo.id, 'approve')
    toast.add({ title: `${updated.number}: ${getWoStatus(updated.status).label}`, color: 'success', icon: 'i-lucide-check' })
  } catch (err) {
    toast.add({ title: 'Aksi ditolak', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    approvingId.value = null
    changed()
  }
}
</script>

<template>
  <div>
    <div v-if="!loaded && !error" class="flex flex-col gap-4 p-4 sm:px-6" aria-busy="true">
      <div v-for="n in 3" :key="n" class="flex items-center gap-3">
        <USkeleton class="size-9 rounded-full" />
        <div class="grid flex-1 gap-2">
          <USkeleton class="h-4 w-40" />
          <USkeleton class="h-4 w-56" />
        </div>
      </div>
    </div>

    <template v-else>
      <div v-if="error" class="p-4 sm:px-6">
        <LoadError title="Keadaan mesin gagal dimuat" :error="error" @retry="plant.load" />
      </div>
      <UEmpty
        v-if="!error && !attention.total"
        icon="i-lucide-circle-check"
        title="Tidak ada yang perlu ditindak"
        description="Mesin yang berjalan normal dan tidak ada WO yang menunggu."
        variant="naked"
        size="sm"
      />

      <ul class="divide-y divide-default">
        <li v-for="item in attention.machines" :key="item.row.machine.id" class="flex items-center gap-3 px-4 py-3 sm:px-6">
          <span class="flex size-9 shrink-0 items-center justify-center rounded-full" :class="REASON[item.reason].class">
            <UIcon :name="REASON[item.reason].icon" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <ULink :to="`/andon/${item.row.machine.code}`" class="block truncate text-sm font-medium text-highlighted">
              {{ item.row.machine.code }} · {{ item.row.machine.name }}
            </ULink>
            <p class="text-sm text-muted">
              {{ reasonText(item) }}
            </p>
          </div>
          <UButton
            v-if="item.reason !== 'stop' && item.row.session && auth.can('workorder:approve')"
            label="Akhiri"
            size="sm"
            color="error"
            variant="soft"
            :aria-label="`Akhiri paksa shift ${item.row.machine.code}`"
            @click="openFinish(item.row)"
          />
          <UButton
            v-else
            :to="`/andon/${item.row.machine.code}`"
            label="Lihat"
            size="sm"
            color="neutral"
            variant="outline"
            :aria-label="`Lihat Andon ${item.row.machine.code}`"
          />
        </li>

        <li v-for="wo in attention.waiting" :key="`wo-${wo.id}`" class="flex items-center gap-3 px-4 py-3 sm:px-6">
          <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning/10 text-warning">
            <UIcon name="i-lucide-clipboard-check" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <ULink :to="`/work-orders/${wo.id}`" class="block truncate text-sm font-medium text-highlighted tabular-nums">
              {{ wo.number }}
            </ULink>
            <p class="text-sm text-muted">
              Menunggu persetujuan · {{ wo.machineCode }} · {{ wo.partNumber }} · {{ formatPcs(wo.plannedQty) }} · {{ formatDateOnly(wo.productionDate, 'd MMM') }}
            </p>
          </div>
          <UButton
            label="Setujui"
            size="sm"
            variant="soft"
            :loading="approvingId === wo.id"
            :disabled="approvingId !== null"
            :aria-label="`Setujui ${wo.number}`"
            @click="approve(wo)"
          />
        </li>
      </ul>

      <div v-if="attention.waitingTotal > attention.waiting.length" class="border-t border-default p-2">
        <UButton
          to="/work-orders?status=WAITING_APPROVAL"
          :label="`Lihat semua ${attention.waitingTotal} WO yang menunggu`"
          trailing-icon="i-lucide-arrow-right"
          color="neutral"
          variant="ghost"
          block
        />
      </div>
    </template>

    <ForceFinishModal v-model:open="finishOpen" :row="finishRow" @finished="changed" />
  </div>
</template>
