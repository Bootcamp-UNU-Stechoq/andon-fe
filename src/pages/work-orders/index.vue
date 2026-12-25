<script setup>
/*
 * Daftar work order harian (P06 bagian 3).
 *
 * - Tombol aksi hanya tampil bila sah: availableActions(status, auth.can)
 *   menyaring tabel WO_ACTIONS di config/workOrder.js
 * - Tolak dan batalkan wajib beralasan (ReasonModal)
 * - Status baru diambil dari respons BE, tidak ditebak di FE
 * - Operator hanya menerima WO mesinnya karena BE yang menyaring; FE tidak
 *   boleh menyaring sendiri dengan machineId
 */
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import { z } from 'zod'
import { listOptions } from '../../api/lookups'
import { setFormErrors } from '../../utils/formErrors'
import * as workOrdersApi from '../../api/workOrders'
import { ALL, useCrudList } from '../../composables/useCrudList'
import { useApprovalsStore } from '../../stores/approvals'
import { useAuthStore } from '../../stores/auth'
import { WO_STATUS, availableActions, getWoStatus } from '../../config/workOrder'
import { formatDateOnly, todayWib } from '../../utils/date'
import { formatNumber } from '../../utils/format'
import FilterToolbar from '../../components/FilterToolbar.vue'
import ReasonModal from '../../components/ReasonModal.vue'

definePage({ meta: { title: 'Work order', permission: 'workorder:read' } })

const auth = useAuthStore()
const approvals = useApprovalsStore()
const toast = useToast()

// ---------------------------------------------------------------------------
// 1. Daftar (pencarian nomor WO, filter status dan tanggal, paginasi di URL)
// ---------------------------------------------------------------------------

const { rows, meta, loading, error, reload, page, search, filters } = useCrudList(
  workOrdersApi.list,
  { filters: { status: ALL, productionDate: '' } }
)

const statusOptions = [
  { label: 'Semua status', value: ALL },
  ...Object.entries(WO_STATUS).map(([value, status]) => ({ label: status.label, value }))
]

// Kolom centang hanya untuk yang bisa mengajukan atau menyetujui
const selectable = computed(() => auth.can('workorder:write') || auth.can('workorder:approve'))
const columns = computed(() => [
  ...(selectable.value ? [{ id: 'select', header: '' }] : []),
  { accessorKey: 'number', header: 'Nomor' },
  { accessorKey: 'productionDate', header: 'Tanggal' },
  { accessorKey: 'shiftName', header: 'Shift' },
  { accessorKey: 'machineCode', header: 'Mesin' },
  { accessorKey: 'partNumber', header: 'Part' },
  { accessorKey: 'plannedQty', header: 'Rencana' },
  { accessorKey: 'status', header: 'Status' },
  { id: 'actions', header: '' }
])

const isFiltered = computed(() => Boolean(search.value || filters.status !== ALL || filters.productionDate))

// ---------------------------------------------------------------------------
// 2. Aksi status
// ---------------------------------------------------------------------------

const busy = ref(false)
const pending = ref(null) // { wo, action } yang menunggu alasan, selama modal terbuka
const reasonOpen = ref(false)

function onAction(wo, action) {
  if (action.needsReason) {
    pending.value = { wo, action }
    reasonOpen.value = true
  } else {
    runAction(wo, action)
  }
}

async function runAction(wo, action, reason) {
  busy.value = true
  try {
    const updated = await workOrdersApi.runAction(wo.id, action.key, action.needsReason ? reason : undefined)
    // Status baru dari BE, bukan ditebak di FE. Baris diganti tanpa memuat ulang tabel.
    rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
    reasonOpen.value = false
    approvals.refresh()
    toast.add({ title: `${updated.number}: ${getWoStatus(updated.status).label}`, color: 'success', icon: 'i-lucide-check' })
  } catch (err) {
    // Status sudah diubah orang lain sejak daftar dimuat: muat ulang agar sesuai kenyataan
    if (err.code === 'INVALID_TRANSITION') reload()
    toast.add({ title: 'Aksi ditolak', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------------------
// 2a. Aksi massal: ajukan atau setujui beberapa WO sekaligus
// ---------------------------------------------------------------------------

// Tolak dan batalkan sengaja tidak ada di sini: alasannya harus per WO
const BULK_ACTIONS = ['submit', 'approve']

const selectedIds = ref([])
const bulkRunning = ref(false)

// Pilihan hanya berlaku untuk baris yang sedang tampil
watch(rows, () => {
  selectedIds.value = selectedIds.value.filter(id => rows.value.some(row => row.id === id))
})

const bulkActionsOf = wo => availableActions(wo.status, auth.can).filter(action => BULK_ACTIONS.includes(action.key))
const selectableRows = computed(() => rows.value.filter(row => bulkActionsOf(row).length > 0))
const allSelected = computed(() => {
  if (!selectedIds.value.length) return false
  return selectedIds.value.length === selectableRows.value.length ? true : 'indeterminate'
})

function toggleAll(value) {
  selectedIds.value = value === true ? selectableRows.value.map(row => row.id) : []
}

function toggleRow(id, value) {
  selectedIds.value = value ? [...selectedIds.value, id] : selectedIds.value.filter(item => item !== id)
}

// Satu tombol per aksi, berisi hanya WO terpilih yang statusnya cocok
const bulkGroups = computed(() => BULK_ACTIONS
  .map((key) => {
    const targets = rows.value.filter(row => selectedIds.value.includes(row.id)
      && bulkActionsOf(row).some(action => action.key === key))
    return { key, targets, label: `${key === 'submit' ? 'Ajukan' : 'Setujui'} ${targets.length} WO` }
  })
  .filter(group => group.targets.length > 0))

async function runBulk(group) {
  bulkRunning.value = true
  const failed = []
  // Berurutan, bukan serentak: satu penolakan tidak mengganggu yang lain dan
  // riwayat di BE tercatat menurut urutan daftar
  for (const wo of group.targets) {
    try {
      const updated = await workOrdersApi.runAction(wo.id, group.key)
      rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
      toggleRow(wo.id, false)
    } catch (err) {
      failed.push(`${wo.number}: ${err.message}`)
    }
  }
  bulkRunning.value = false
  approvals.refresh()

  const done = group.targets.length - failed.length
  if (done > 0) {
    toast.add({ title: `${done} WO ${group.key === 'submit' ? 'diajukan' : 'disetujui'}`, color: 'success', icon: 'i-lucide-check' })
  }
  if (failed.length > 0) {
    toast.add({ title: `${failed.length} WO gagal`, description: failed.join('; '), color: 'error', icon: 'i-lucide-circle-alert', duration: 10000 })
    reload() // status di layar mungkin sudah usang
  }
}

// ---------------------------------------------------------------------------
// 3. Bentuk WO harian dari rencana bulanan (workorder:write)
// ---------------------------------------------------------------------------

const createOpen = ref(false)
const savingDraft = ref(false)
const draftForm = useTemplateRef('draftForm')
const machines = ref([])
const items = ref([])
const shifts = ref([])
const draft = reactive({})
const draftSchema = z.object({
  productionDate: z.iso.date('Tanggal produksi wajib diisi'),
  shiftId: z.number({ error: 'Pilih shift' }).int(),
  machineId: z.number({ error: 'Pilih mesin' }).int(),
  itemId: z.number({ error: 'Pilih part' }).int(),
  planQty: z.number({ error: 'Isi jumlah rencana' }).int().positive()
})
const machineItems = computed(() => {
  const machine = machines.value.find(option => option.value === draft.machineId)
  return items.value.filter(option => machine?.row.itemIds?.includes(option.value))
})
const loadingOptions = ref(false)
const optionsError = ref(null)

async function openCreate() {
  Object.assign(draft, {
    productionDate: filters.productionDate || todayWib(),
    shiftId: undefined,
    machineId: undefined,
    itemId: undefined,
    planQty: 1
  })
  createOpen.value = true
  loadingOptions.value = true
  optionsError.value = null
  try {
    const [machineOptions, itemOptions, shiftOptions] = await Promise.all([
      listOptions('/machines', row => `${row.code} · ${row.name}`),
      listOptions('/items', row => `${row.partNumber} · ${row.partName}`),
      listOptions('/shifts', row => row.name)
    ])
    machines.value = machineOptions
    items.value = itemOptions
    shifts.value = shiftOptions
  } catch (err) {
    optionsError.value = err.message
  } finally {
    loadingOptions.value = false
  }
}

async function createDraft(event) {
  savingDraft.value = true
  try {
    const created = await workOrdersApi.create(event.data)
    createOpen.value = false
    toast.add({ title: `${created.number} disimpan sebagai draft`, color: 'success' })
    await reload()
  } catch (err) {
    if (!setFormErrors(draftForm.value, err)) toast.add({ title: 'Draft gagal dibuat', description: err.message, color: 'error' })
  } finally {
    savingDraft.value = false
  }
}

const generateOpen = ref(false)
const generateDate = ref('')
const generating = ref(false)

function openGenerate() {
  generateDate.value = filters.productionDate || todayWib()
  generateOpen.value = true
}

async function generate() {
  generating.value = true
  try {
    const result = await workOrdersApi.generate(generateDate.value)
    toast.add({
      title: `${result.created} WO Draft dibentuk untuk ${generateDate.value}`,
      description: result.skipped > 0 ? `${result.skipped} baris rencana dilewati karena sudah punya WO` : undefined,
      color: result.created > 0 ? 'success' : 'info',
      icon: 'i-lucide-check'
    })
    generateOpen.value = false
    // Tampilkan WO tanggal itu; bila filternya sudah sama, watcher tidak jalan, jadi muat ulang manual
    if (filters.productionDate === generateDate.value) reload()
    else filters.productionDate = generateDate.value
  } catch (err) {
    toast.add({ title: 'WO gagal dibentuk', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    generating.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="work-orders">
    <template #header>
      <UDashboardNavbar title="Work order">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            v-if="auth.can('workorder:write')"
            icon="i-lucide-plus"
            label="Tambah draft"
            aria-label="Tambah draft"
            variant="outline"
            :ui="{ label: 'hidden sm:inline' }"
            @click="openCreate"
          />
          <UButton
            v-if="auth.can('workorder:write')"
            icon="i-lucide-calendar-plus"
            label="Bentuk dari rencana"
            aria-label="Bentuk WO dari rencana"
            :ui="{ label: 'hidden sm:inline' }"
            @click="openGenerate"
          />
        </template>
      </UDashboardNavbar>

      <FilterToolbar>
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari nomor WO, mesin, atau part…"
          aria-label="Cari work order"
          class="w-full sm:w-64"
        />
        <USelect
          v-model="filters.status"
          :items="statusOptions"
          aria-label="Filter status"
          class="min-w-0 flex-1 sm:w-52 sm:flex-none"
        />
        <UInput
          v-model="filters.productionDate"
          type="date"
          aria-label="Tanggal produksi"
          class="min-w-0 flex-1 sm:w-44 sm:flex-none"
        />
        <UButton
          v-if="filters.productionDate"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          aria-label="Hapus filter tanggal"
          @click="filters.productionDate = ''"
        />
      </FilterToolbar>
    </template>

    <template #body>
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Daftar work order gagal dimuat"
        :description="error.message"
        :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', onClick: reload }]"
      />

      <UTable
        v-else
        :data="rows"
        :columns="columns"
        :loading="loading"
        class="hidden shrink-0 md:block"
      >
        <template #select-header>
          <UCheckbox
            :model-value="allSelected"
            :disabled="!selectableRows.length || bulkRunning"
            aria-label="Pilih semua WO yang bisa diajukan atau disetujui"
            @update:model-value="toggleAll"
          />
        </template>
        <template #select-cell="{ row }">
          <UCheckbox
            v-if="bulkActionsOf(row.original).length"
            :model-value="selectedIds.includes(row.original.id)"
            :disabled="bulkRunning"
            :aria-label="`Pilih ${row.original.number}`"
            @update:model-value="value => toggleRow(row.original.id, value)"
          />
        </template>

        <template #number-cell="{ row }">
          <ULink :to="`/work-orders/${row.original.id}`" class="font-medium text-primary tabular-nums">
            {{ row.original.number }}
          </ULink>
        </template>

        <template #productionDate-cell="{ row }">
          {{ formatDateOnly(row.original.productionDate) }}
        </template>

        <template #shiftName-cell="{ row }">
          {{ row.original.shiftName ?? '-' }}
        </template>

        <template #plannedQty-cell="{ row }">
          <span class="tabular-nums">{{ formatNumber(row.original.plannedQty) }}</span>
        </template>

        <template #status-cell="{ row }">
          <UBadge
            :label="getWoStatus(row.original.status).label"
            :color="getWoStatus(row.original.status).color"
            variant="subtle"
          />
        </template>

        <template #actions-cell="{ row }">
          <div class="flex justify-end gap-1">
            <UButton
              v-for="action in availableActions(row.original.status, auth.can)"
              :key="action.key"
              :label="action.label"
              size="sm"
              variant="soft"
              :color="action.needsReason ? 'error' : 'primary'"
              :disabled="busy || bulkRunning"
              @click="onAction(row.original, action)"
            />
          </div>
        </template>

        <template #empty>
          <UEmpty
            icon="i-lucide-clipboard-list"
            :title="isFiltered ? 'Tidak ada work order yang cocok' : 'Belum ada work order'"
            :description="isFiltered ? 'Ubah kata kunci atau filter.' : 'Work order dibentuk dari rencana bulanan.'"
            variant="naked"
          />
        </template>
      </UTable>

      <!-- Ponsel: satu WO satu kartu, tabel delapan kolom tidak muat -->
      <div v-if="!error" class="flex flex-col gap-3 md:hidden">
        <template v-if="loading && !rows.length">
          <USkeleton v-for="n in 4" :key="n" class="h-32" />
        </template>
        <UEmpty
          v-else-if="!rows.length"
          icon="i-lucide-clipboard-list"
          :title="isFiltered ? 'Tidak ada work order yang cocok' : 'Belum ada work order'"
          variant="naked"
        />
        <article v-for="wo in rows" :key="wo.id" class="flex flex-col gap-2 rounded-lg p-3 ring ring-default">
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <UCheckbox
                v-if="selectable && bulkActionsOf(wo).length"
                :model-value="selectedIds.includes(wo.id)"
                :disabled="bulkRunning"
                :aria-label="`Pilih ${wo.number}`"
                @update:model-value="value => toggleRow(wo.id, value)"
              />
              <ULink :to="`/work-orders/${wo.id}`" class="truncate font-medium text-primary tabular-nums">
                {{ wo.number }}
              </ULink>
            </div>
            <UBadge :label="getWoStatus(wo.status).label" :color="getWoStatus(wo.status).color" variant="subtle" />
          </div>
          <p class="text-sm text-muted">
            {{ formatDateOnly(wo.productionDate) }} · {{ wo.shiftName ?? '-' }} · {{ wo.machineCode }}
          </p>
          <p class="text-sm">
            {{ wo.partNumber }} · <span class="font-medium tabular-nums">{{ formatNumber(wo.plannedQty) }} pcs</span>
          </p>
          <div v-if="availableActions(wo.status, auth.can).length" class="flex flex-wrap gap-2">
            <UButton
              v-for="action in availableActions(wo.status, auth.can)"
              :key="action.key"
              :label="action.label"
              variant="soft"
              :color="action.needsReason ? 'error' : 'primary'"
              :disabled="busy || bulkRunning"
              @click="onAction(wo, action)"
            />
          </div>
        </article>
      </div>

      <!-- Bilah aksi massal menempel di bawah selama ada yang dipilih -->
      <div
        v-if="selectedIds.length"
        class="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-elevated p-3 shadow-lg ring ring-default"
      >
        <span class="text-sm font-medium text-highlighted">{{ selectedIds.length }} WO dipilih</span>
        <div class="flex flex-wrap gap-2">
          <UButton
            label="Batal pilih"
            color="neutral"
            variant="ghost"
            :disabled="bulkRunning"
            @click="selectedIds = []"
          />
          <UButton
            v-for="group in bulkGroups"
            :key="group.key"
            :label="group.label"
            icon="i-lucide-check"
            :loading="bulkRunning"
            @click="runBulk(group)"
          />
        </div>
      </div>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} work order
        </p>
        <UPagination
          v-if="meta.total > meta.limit"
          v-model:page="page"
          :total="meta.total"
          :items-per-page="meta.limit"
        />
      </div>
    </template>
  </UDashboardPanel>

  <ReasonModal
    v-model:open="reasonOpen"
    :title="`${pending?.action.label ?? ''} ${pending?.wo.number ?? ''}`"
    :loading="busy"
    @confirm="reason => runAction(pending.wo, pending.action, reason)"
  />

  <UModal v-model:open="createOpen" title="Tambah draft work order">
    <template #body>
      <UAlert
        v-if="optionsError"
        color="error"
        title="Masterdata gagal dimuat"
        :description="optionsError"
      />
      <UForm
        v-else
        ref="draftForm"
        :state="draft"
        :schema="draftSchema"
        class="space-y-4"
        @submit="createDraft"
      >
        <UFormField name="productionDate" label="Tanggal produksi" required>
          <UInput v-model="draft.productionDate" type="date" class="w-full" />
        </UFormField>
        <UFormField name="shiftId" label="Shift" required>
          <USelect
            v-model="draft.shiftId"
            :items="shifts"
            value-key="value"
            :loading="loadingOptions"
            class="w-full"
          />
        </UFormField>
        <UFormField name="machineId" label="Mesin" required>
          <USelect
            v-model="draft.machineId"
            :items="machines"
            value-key="value"
            :loading="loadingOptions"
            class="w-full"
            @update:model-value="draft.itemId = undefined"
          />
        </UFormField>
        <UFormField name="itemId" label="Part" required>
          <USelect
            v-model="draft.itemId"
            :items="machineItems"
            value-key="value"
            :disabled="!draft.machineId"
            class="w-full"
          />
        </UFormField>
        <UFormField name="planQty" label="Jumlah rencana" required>
          <UInputNumber v-model="draft.planQty" :min="1" class="w-full" />
        </UFormField>
        <UButton
          type="submit"
          label="Simpan sebagai draft"
          :loading="savingDraft"
          :disabled="loadingOptions"
        />
      </UForm>
    </template>
  </UModal>

  <UModal
    v-model:open="generateOpen"
    title="Bentuk WO dari rencana bulanan"
    description="Satu WO Draft dibuat untuk setiap baris rencana pada tanggal itu. Baris yang sudah punya WO dilewati."
  >
    <template #body>
      <UFormField label="Tanggal produksi" required>
        <UInput v-model="generateDate" type="date" class="w-48" />
      </UFormField>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Batal"
          color="neutral"
          variant="ghost"
          @click="generateOpen = false"
        />
        <UButton
          label="Bentuk WO"
          :disabled="!generateDate"
          :loading="generating"
          @click="generate"
        />
      </div>
    </template>
  </UModal>
</template>
