<script setup>
/*
 * Riwayat shift milik operator yang login, terbaru dulu. Angkanya dari BE;
 * durasi dan downtime memakai shiftSummary, sama dengan panel Playground.
 * Ini bukan OEE resmi, yang hanya ada di laporan.
 *
 * Contoh: <OperatorShiftHistory />
 */
import { computed, ref, watch } from 'vue'
import { normalizeError } from '../../api/errors'
import { listMine } from '../../api/shiftSessions'
import { formatWib } from '../../utils/date'
import { formatDuration, formatNumber, formatPcs } from '../../utils/format'
import { shiftSummary } from '../../utils/shiftSummary'
import ListFooter from '../ListFooter.vue'
import LoadError from '../LoadError.vue'

const page = ref(1)
const limit = ref(10)
const rows = ref([])
const total = ref(0)
const loading = ref(false)
const error = ref(null)
let seq = 0

async function load() {
  const current = ++seq
  loading.value = true
  error.value = null
  try {
    const result = await listMine({ page: page.value, limit: limit.value })
    if (current !== seq) return
    rows.value = result.rows
    total.value = result.meta.total
  } catch (err) {
    if (current === seq) error.value = normalizeError(err)
  } finally {
    if (current === seq) loading.value = false
  }
}

watch([page, limit], load, { immediate: true })

const items = computed(() => rows.value.map((row) => {
  const summary = shiftSummary({ output: row.output, ng: row.ng, startedAt: row.startedAt, totals: row.totals, now: row.finishedAt })
  return {
    id: row.id,
    title: `${row.workOrder?.machineCode ?? '-'} · ${row.workOrder?.partNumber ?? '-'}`,
    time: `${formatWib(row.startedAt, 'EEE, d MMM HH:mm')}–${formatWib(row.finishedAt, 'HH:mm')} WIB`,
    number: row.workOrder?.number,
    facts: [
      { label: 'Output', value: formatNumber(row.output), note: `dari ${formatPcs(row.workOrder?.plannedQty)}` },
      { label: 'NG', value: formatNumber(row.ng), note: 'pcs' },
      { label: 'Downtime', value: formatDuration(summary.downtimeSec) },
      { label: 'Lama shift', value: formatDuration(summary.workSec) }
    ]
  }
}))
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="riwayat-shift">
    <h2 id="riwayat-shift" class="text-xl font-semibold text-highlighted">
      Riwayat shift saya
    </h2>

    <LoadError
      v-if="error"
      title="Riwayat gagal dimuat"
      :error="error"
      :loading="loading"
      @retry="load"
    />
    <div v-else-if="loading && !rows.length" class="flex flex-col gap-2" aria-busy="true">
      <USkeleton v-for="n in 3" :key="n" class="h-20" />
    </div>
    <UEmpty
      v-else-if="!rows.length"
      icon="i-lucide-history"
      title="Belum ada shift yang selesai"
      description="Hasil shift Anda tampil di sini setelah menekan Finish shift."
      variant="naked"
    />
    <template v-else>
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <ul class="divide-y divide-default" :aria-busy="loading">
          <li v-for="item in items" :key="item.id" class="grid gap-3 px-4 py-3 sm:px-6 lg:grid-cols-5 lg:items-center">
            <div class="min-w-0 lg:col-span-2">
              <p class="text-lg font-semibold text-highlighted">
                {{ item.title }}
              </p>
              <p class="text-sm text-muted tabular-nums">
                {{ item.time }}
              </p>
              <p class="text-sm text-muted tabular-nums">
                {{ item.number }}
              </p>
            </div>
            <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-3">
              <div v-for="fact in item.facts" :key="fact.label">
                <dt class="text-sm text-muted">
                  {{ fact.label }}
                </dt>
                <dd class="font-semibold text-highlighted tabular-nums">
                  {{ fact.value }}
                  <span v-if="fact.note" class="text-sm font-normal text-muted">{{ fact.note }}</span>
                </dd>
              </div>
            </dl>
          </li>
        </ul>
      </UCard>
      <ListFooter
        v-model:page="page"
        v-model:limit="limit"
        :total="total"
        noun="shift"
      />
    </template>
  </section>
</template>
