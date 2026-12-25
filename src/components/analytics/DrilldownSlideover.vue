<script setup>
/*
 * Panel samping drill-down: daftar baris di balik satu batang/titik grafik,
 * berhalaman dari BE (bawaan 20 baris).
 *
 * Halaman mengirim `fetch`, fungsi ({ page, limit }) → { rows, meta } yang
 * sudah membawa filter dan target klik. Setiap klik baru membuat fungsi baru,
 * sehingga daftar kembali ke halaman 1.
 *
 * Contoh:
 *   <DrilldownSlideover v-model:open="drill.open" :title="drill.title" :columns="columns" :fetch="drill.fetch">
 *     <template #summary="{ meta }">Total NG {{ formatPcs(meta.ngQty) }}</template>
 *   </DrilldownSlideover>
 *
 * Kolom memakai bentuk UTable: { accessorKey, header, cell? }. Klik baris
 * dikirim lewat emit select (dipakai OEE untuk membuka rincian sesi).
 */
import { ref, watch } from 'vue'
import { normalizeError } from '../../api/errors'
import ListFooter from '../ListFooter.vue'
import LoadError from '../LoadError.vue'

const open = defineModel('open', { type: Boolean, default: false })

const props = defineProps({
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  columns: { type: Array, required: true },
  fetch: { type: Function, default: null },
  // Baris bisa diklik (emit select) atau tidak
  selectable: { type: Boolean, default: false }
})

const emit = defineEmits(['select'])

const page = ref(1)
const limit = ref(20)
const rows = ref([])
const meta = ref({ page: 1, limit: limit.value, total: 0 })
const loading = ref(false)
const error = ref(null)
let seq = 0

async function run() {
  if (!props.fetch) return
  const current = ++seq
  loading.value = true
  error.value = null
  try {
    const result = await props.fetch({ page: page.value, limit: limit.value })
    if (current !== seq) return
    rows.value = result.rows
    meta.value = result.meta
  } catch (err) {
    if (current === seq) error.value = normalizeError(err)
  } finally {
    if (current === seq) loading.value = false
  }
}

// Target klik baru: kosongkan daftar lama lalu mulai dari halaman 1
watch(() => props.fetch, () => {
  rows.value = []
  meta.value = { page: 1, limit: limit.value, total: 0 }
  if (page.value === 1) run()
  else page.value = 1
}, { immediate: true })

watch([page, limit], run)

function onSelect(event, row) {
  if (props.selectable) emit('select', row.original)
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :description="description || undefined"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <LoadError
          v-if="error"
          title="Rincian gagal dimuat"
          :error="error"
          @retry="run"
        />

        <template v-else>
          <div v-if="!loading || rows.length" class="text-sm text-muted">
            <slot name="summary" :meta="meta" />
          </div>

          <UTable
            :data="rows"
            :columns="columns"
            :loading="loading"
            :on-select="selectable ? onSelect : undefined"
            :class="selectable ? '[&_tbody_tr]:cursor-pointer' : ''"
          >
            <template #empty>
              <UEmpty
                icon="i-lucide-list-x"
                title="Tidak ada data"
                description="Tidak ada baris untuk titik grafik ini."
                variant="naked"
              />
            </template>
          </UTable>

          <ListFooter v-model:page="page" v-model:limit="limit" :total="meta.total" />
        </template>
      </div>
    </template>
  </USlideover>
</template>
