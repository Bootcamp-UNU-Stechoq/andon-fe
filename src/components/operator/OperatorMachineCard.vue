<script setup>
/*
 * Satu mesin di halaman Operator: shift yang berjalan dan work order yang siap.
 * Kartu hanya membuka Playground; start shift tetap terjadi di sana.
 *
 *   ?session=ID  melanjutkan shift itu
 *   ?wo=ID       work order itu sudah terpilih, operator tinggal menekan Start shift
 *
 * Contoh: <OperatorMachineCard :machine="machine" :pending="2" />
 */
import { computed, ref } from 'vue'
import { formatDateOnly, formatWib } from '../../utils/date'
import { formatNumber, formatPcs } from '../../utils/format'
import StatusBadge from '../StatusBadge.vue'

const VISIBLE = 3

const props = defineProps({
  // Satu baris groupByMachine() (utils/operatorBoard.js)
  machine: { type: Object, required: true },
  // Event di tablet ini yang belum terkirim untuk shift yang berjalan
  pending: { type: Number, default: 0 }
})

const DUE = {
  today: { label: 'Hari ini', color: 'success' },
  past: { label: 'Terlewat', color: 'warning' },
  future: { label: 'Mendatang', color: 'neutral' }
}

const session = computed(() => props.machine.session)
const planned = computed(() => session.value?.workOrder?.plannedQty ?? 0)

const expanded = ref(false)
const orders = computed(() => (expanded.value ? props.machine.orders : props.machine.orders.slice(0, VISIBLE)))
</script>

<template>
  <UCard
    :variant="session ? 'subtle' : 'outline'"
    :class="session ? 'ring-2 ring-primary' : ''"
    :ui="{ body: 'flex flex-col gap-4' }"
  >
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-2xl font-bold text-highlighted">
          {{ machine.code }}
          <span class="text-base font-normal text-muted">{{ machine.name }}</span>
        </h2>
        <StatusBadge
          v-if="session"
          :state="session.state"
          :since="session.stateSince"
          size="xl"
        />
        <UBadge
          v-else
          label="Siap dimulai"
          color="neutral"
          variant="outline"
          size="xl"
        />
      </div>
    </template>

    <template v-if="session">
      <div>
        <p class="text-lg font-semibold text-highlighted">
          {{ session.workOrder?.partNumber }} · {{ session.workOrder?.partName }}
        </p>
        <p class="text-muted">
          {{ session.workOrder?.number }} · mulai {{ formatWib(session.startedAt, 'd MMM HH:mm') }} WIB
        </p>
      </div>
      <div>
        <p class="flex items-baseline gap-2">
          <span class="text-5xl font-bold text-highlighted tabular-nums">{{ formatNumber(session.output) }}</span>
          <span class="text-lg text-muted">dari {{ formatPcs(planned) }}</span>
        </p>
        <UProgress
          :model-value="Math.min(session.output, planned)"
          :max="planned || 1"
          class="mt-2"
          :aria-label="`Output ${machine.code}`"
        />
      </div>
      <UAlert
        v-if="pending"
        color="warning"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="`${formatNumber(pending)} catatan belum terkirim`"
        description="Tersimpan di tablet ini. Buka shift agar terkirim."
      />
      <UButton
        :to="{ path: '/playground', query: { session: session.id } }"
        label="Lanjutkan shift"
        :aria-label="`Lanjutkan shift ${machine.code}`"
        icon="i-lucide-play"
        size="xl"
        block
        class="min-h-16 text-xl"
      />
    </template>

    <section v-if="machine.orders.length" class="flex flex-col gap-2">
      <h3 v-if="session" class="font-medium text-muted">
        Berikutnya, setelah shift ini diakhiri
      </h3>
      <ul class="flex flex-col gap-2">
        <li v-for="wo in orders" :key="wo.id">
          <!-- Mesin yang masih menjalankan shift tidak bisa memulai WO lain (MACHINE_BUSY) -->
          <component
            :is="session ? 'div' : 'RouterLink'"
            v-bind="session ? {} : { to: { path: '/playground', query: { wo: wo.id } } }"
            class="flex min-h-16 items-center justify-between gap-3 rounded-lg px-4 py-3 ring ring-default"
            :class="session ? '' : 'transition-colors hover:bg-elevated focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none'"
          >
            <span class="min-w-0">
              <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span class="text-lg font-semibold text-highlighted">{{ wo.partNumber }}</span>
                <UBadge :label="DUE[wo.due].label" :color="DUE[wo.due].color" variant="subtle" />
              </span>
              <span class="block text-muted">{{ formatDateOnly(wo.productionDate, 'd MMM') }} · {{ wo.shiftName }} · {{ formatPcs(wo.plannedQty) }}</span>
              <span class="block text-sm text-muted tabular-nums">{{ wo.number }}</span>
            </span>
            <span v-if="!session" class="flex shrink-0 items-center gap-1 font-medium text-primary">
              Pilih <UIcon name="i-lucide-chevron-right" class="size-5" />
            </span>
          </component>
        </li>
      </ul>
      <UButton
        v-if="machine.orders.length > VISIBLE"
        :label="expanded ? 'Tampilkan lebih sedikit' : `Tampilkan ${machine.orders.length - VISIBLE} lainnya`"
        :icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        size="xl"
        color="neutral"
        variant="ghost"
        block
        @click="expanded = !expanded"
      />
    </section>
  </UCard>
</template>
