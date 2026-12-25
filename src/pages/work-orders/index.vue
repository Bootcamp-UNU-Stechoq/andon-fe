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
import { useRoute, useRouter } from 'vue-router'
import { useClipboard } from '@vueuse/core'
import { z } from 'zod'
import { listOptions } from '../../api/lookups'
import { setFormErrors } from '../../utils/formErrors'
import * as workOrdersApi from '../../api/workOrders'
import { ALL, useCrudList } from '../../composables/useCrudList'
import { useAttentionStore } from '../../stores/attention'
import { useAuthStore } from '../../stores/auth'
import { WO_STATUS, availableActions, getWoStatus } from '../../config/workOrder'
import { formatDateOnly, todayWib } from '../../utils/date'
import { formatNumber } from '../../utils/format'
import DatePicker from '../../components/DatePicker.vue'
import ListFooter from '../../components/ListFooter.vue'
import LoadError from '../../components/LoadError.vue'
import PageNavbar from '../../components/PageNavbar.vue'
import ReasonModal from '../../components/ReasonModal.vue'
import WoStatusBadge from '../../components/WoStatusBadge.vue'

definePage({ meta: { title: 'Work order', permission: 'workorder:read' } })

const auth = useAuthStore()
const attention = useAttentionStore()
const toast = useToast()
const route = useRoute()
const router = useRouter()

// ---------------------------------------------------------------------------
// 1. Daftar (pencarian nomor WO, filter status dan tanggal, paginasi di URL)
// ---------------------------------------------------------------------------

const { rows, meta, loading, error, reload, page, limit, search, filters } = useCrudList(
  workOrdersApi.list,
  { filters: { status: ALL, productionDate: '' } }
)

// Status adalah filter yang paling sering dipakai, jadi berupa tab
const statusTabs = computed(() => [
  { label: 'Semua', value: ALL },
  ...Object.entries(WO_STATUS).map(([value, status]) => ({
    label: status.label,
    value,
    badge: value === 'WAITING_APPROVAL' && attention.waitingTotal > 0
      ? { label: String(attention.waitingTotal), color: 'warning', variant: 'subtle' }
      : undefined
  }))
])

// Kolom centang hanya untuk yang bisa mengajukan atau menyetujui
const selectable = computed(() => auth.can('workorder:write') || auth.can('workorder:approve'))
const columns = computed(() => [
  ...(selectable.value ? [{ id: 'select', header: '', enableHiding: false }] : []),
  { accessorKey: 'number', header: 'Nomor', enableHiding: false },
  { accessorKey: 'productionDate', header: 'Tanggal' },
  { accessorKey: 'shiftName', header: 'Shift' },
  { accessorKey: 'machineCode', header: 'Mesin' },
  { accessorKey: 'partNumber', header: 'Part' },
  { accessorKey: 'plannedQty', header: 'Rencana', meta: { class: { th: 'text-end', td: 'text-end' } } },
  { accessorKey: 'status', header: 'Status' },
  { id: 'actions', header: '', enableHiding: false, meta: { class: { td: 'text-end' } } }
])

// Kolom yang disembunyikan pengguna lewat tombol "Kolom"
const columnVisibility = ref({})
const columnItems = computed(() => columns.value
  .filter(column => column.enableHiding !== false)
  .map(column => ({
    label: column.header,
    type: 'checkbox',
    checked: columnVisibility.value[column.accessorKey] !== false,
    onUpdateChecked: (checked) => {
      columnVisibility.value = { ...columnVisibility.value, [column.accessorKey]: checked }
    },
    onSelect: event => event.preventDefault() // menu tetap terbuka
  })))

const isFiltered = computed(() => Boolean(search.value || filters.status !== ALL || filters.productionDate))

function resetFilters() {
  search.value = ''
  Object.assign(filters, { status: ALL, productionDate: '' })
}

function openDetail(_event, row) {
  router.push(`/work-orders/${row.original.id}`)
}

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

// Aksi yang memajukan WO (ajukan, setujui) tampil sebagai tombol; yang lain,
// termasuk tolak dan batalkan, ada di menu baris agar tidak tertekan tanpa sengaja
const primaryAction = wo => availableActions(wo.status, auth.can).find(action => !action.needsReason)

const { copy } = useClipboard({ legacy: true })

function rowMenu(wo) {
  const others = availableActions(wo.status, auth.can).filter(action => action.needsReason)
  return [
    [
      { label: 'Lihat detail', icon: 'i-lucide-eye', to: `/work-orders/${wo.id}` },
      {
        label: 'Salin nomor',
        icon: 'i-lucide-copy',
        onSelect: () => {
          copy(wo.number)
          toast.add({ title: `${wo.number} disalin`, icon: 'i-lucide-check' })
        }
      }
    ],
    others.map(action => ({
      label: action.label,
      icon: action.icon,
      color: 'error',
      disabled: busy.value || bulkRunning.value,
      onSelect: () => onAction(wo, action)
    }))
  ].filter(group => group.length > 0)
}

async function runAction(wo, action, reason) {
  busy.value = true
  try {
    const updated = await workOrdersApi.runAction(wo.id, action.key, action.needsReason ? reason : undefined)
    // Status baru dari BE, bukan ditebak di FE. Baris diganti tanpa memuat ulang tabel.
    rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
    reasonOpen.value = false
    attention.refresh()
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

const bulkActionsOf = wo => availableActions(wo.status, auth.can).filter(action => BULK_ACTIONS.includes(action.key))

// Pilihan baris milik UTable: { [id]: true }
const rowSelection = ref({})
const bulkRunning = ref(false)
const selectionOptions = {
  enableRowSelection: row => bulkActionsOf(row.original).length > 0 && !bulkRunning.value
}
const rowId = row => String(row.id)
const selectedCount = computed(() => Object.keys(rowSelection.value).length)

// Pilihan hanya berlaku untuk baris yang sedang tampil
watch(rows, () => {
  rowSelection.value = Object.fromEntries(Object.entries(rowSelection.value)
    .filter(([id]) => rows.value.some(row => rowId(row) === id)))
})

function toggleRow(id, value) {
  const next = { ...rowSelection.value, [id]: true }
  if (!value) delete next[id]
  rowSelection.value = next
}

// Satu tombol per aksi, berisi hanya WO terpilih yang statusnya cocok
const bulkGroups = computed(() => BULK_ACTIONS
  .map((key) => {
    const targets = rows.value.filter(row => rowSelection.value[row.id]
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
  attention.refresh()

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
    toast.add({ title: `${created.number} disimpan sebagai draft`, color: 'success', icon: 'i-lucide-check' })
    await reload()
  } catch (err) {
    if (!setFormErrors(draftForm.value, err)) toast.add({ title: 'Draft gagal dibuat', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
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

// Palet perintah (⌘K) membuka modal lewat ?action=create | generate
watch(() => route.query.action, (action) => {
  if (!action) return
  if (auth.can('workorder:write')) {
    if (action === 'create') openCreate()
    if (action === 'generate') openGenerate()
  }
  router.replace({ query: { ...route.query, action: undefined } })
}, { immediate: true })

async function generate() {
  generating.value = true
  try {
    const result = await workOrdersApi.generate(generateDate.value)
    toast.add({
      title: `${result.created} WO Draft dibentuk untuk ${formatDateOnly(generateDate.value)}`,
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
      <PageNavbar title="Work order">
        <template v-if="auth.can('workorder:write')">
          <UButton
            icon="i-lucide-plus"
            label="Tambah draft"
            aria-label="Tambah draft"
            color="neutral"
            variant="outline"
            :ui="{ label: 'hidden sm:inline' }"
            @click="openCreate"
          />
          <UButton
            icon="i-lucide-calendar-plus"
            label="Bentuk dari rencana"
            aria-label="Bentuk WO dari rencana"
            :ui="{ label: 'hidden sm:inline' }"
            @click="openGenerate"
          />
        </template>
      </PageNavbar>

      <UDashboardToolbar :ui="{ root: 'items-end' }">
        <UTabs
          v-model="filters.status"
          :items="statusTabs"
          :content="false"
          variant="link"
          color="neutral"
          aria-label="Filter status"
          class="-mb-px"
          :ui="{ list: 'border-0 mb-0', trigger: 'shrink-0' }"
        />
      </UDashboardToolbar>
    </template>

    <template #body>
      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari nomor WO, mesin, atau part…"
          aria-label="Cari work order"
          class="w-full sm:w-72"
        />
        <DatePicker
          v-model="filters.productionDate"
          clearable
          aria-label="Tanggal produksi"
          class="min-w-0 flex-1 sm:w-44 sm:flex-none"
        />
        <UButton
          v-if="isFiltered"
          label="Atur ulang"
          icon="i-lucide-rotate-ccw"
          color="neutral"
          variant="ghost"
          @click="resetFilters"
        />
        <UDropdownMenu :items="columnItems" :content="{ align: 'end' }">
          <UButton
            label="Kolom"
            icon="i-lucide-settings-2"
            color="neutral"
            variant="outline"
            class="ms-auto hidden md:inline-flex"
          />
        </UDropdownMenu>
      </div>

      <LoadError
        v-if="error"
        title="Daftar work order gagal dimuat"
        :error="error"
        @retry="reload"
      />

      <UTable
        v-else
        v-model:row-selection="rowSelection"
        v-model:column-visibility="columnVisibility"
        :data="rows"
        :columns="columns"
        :loading="loading"
        :get-row-id="rowId"
        :row-selection-options="selectionOptions"
        :on-select="openDetail"
        class="hidden shrink-0 md:block"
        :ui="{ tr: 'data-[selectable=true]:cursor-pointer' }"
      >
        <template #select-header="{ table }">
          <UCheckbox
            :model-value="table.getIsSomePageRowsSelected() ? 'indeterminate' : table.getIsAllPageRowsSelected()"
            :disabled="!rows.some(wo => bulkActionsOf(wo).length) || bulkRunning"
            aria-label="Pilih semua WO yang bisa diajukan atau disetujui"
            @update:model-value="value => table.toggleAllPageRowsSelected(!!value)"
          />
        </template>
        <template #select-cell="{ row }">
          <UCheckbox
            v-if="bulkActionsOf(row.original).length"
            :model-value="row.getIsSelected()"
            :disabled="bulkRunning"
            :aria-label="`Pilih ${row.original.number}`"
            @update:model-value="value => row.toggleSelected(!!value)"
            @click.stop
          />
        </template>

        <template #number-cell="{ row }">
          <ULink :to="`/work-orders/${row.original.id}`" class="font-medium text-highlighted tabular-nums hover:underline" @click.stop>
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
          <WoStatusBadge :status="row.original.status" />
        </template>

        <template #actions-cell="{ row }">
          <div class="flex justify-end gap-1" @click.stop>
            <UButton
              v-if="primaryAction(row.original)"
              :label="primaryAction(row.original).label"
              :icon="primaryAction(row.original).icon"
              size="sm"
              variant="soft"
              :disabled="busy || bulkRunning"
              :aria-label="`${primaryAction(row.original).label} ${row.original.number}`"
              @click="onAction(row.original, primaryAction(row.original))"
            />
            <UDropdownMenu :items="rowMenu(row.original)" :content="{ align: 'end' }">
              <UButton
                icon="i-lucide-ellipsis-vertical"
                size="sm"
                color="neutral"
                variant="ghost"
                :aria-label="`Menu ${row.original.number}`"
              />
            </UDropdownMenu>
          </div>
        </template>

        <template #empty>
          <UEmpty
            icon="i-lucide-clipboard-list"
            :title="isFiltered ? 'Tidak ada work order yang cocok' : 'Belum ada work order'"
            :description="isFiltered ? 'Ubah kata kunci atau filter.' : 'Work order dibentuk dari rencana bulanan.'"
            :actions="isFiltered ? [{ label: 'Atur ulang filter', icon: 'i-lucide-rotate-ccw', color: 'neutral', variant: 'outline', onClick: resetFilters }] : []"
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
          :actions="isFiltered ? [{ label: 'Atur ulang filter', icon: 'i-lucide-rotate-ccw', color: 'neutral', variant: 'outline', onClick: resetFilters }] : []"
          variant="naked"
        />
        <UCard
          v-for="wo in rows"
          :key="wo.id"
          :ui="{ body: 'flex flex-col gap-3 p-4' }"
          :class="rowSelection[wo.id] ? 'ring-primary' : ''"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <UCheckbox
                v-if="selectable && bulkActionsOf(wo).length"
                :model-value="Boolean(rowSelection[wo.id])"
                :disabled="bulkRunning"
                :aria-label="`Pilih ${wo.number}`"
                @update:model-value="value => toggleRow(wo.id, value)"
              />
              <ULink :to="`/work-orders/${wo.id}`" class="truncate font-medium text-highlighted tabular-nums">
                {{ wo.number }}
              </ULink>
            </div>
            <WoStatusBadge :status="wo.status" />
          </div>
          <div class="flex items-end justify-between gap-2">
            <div class="min-w-0 text-sm text-muted">
              <p>{{ formatDateOnly(wo.productionDate) }} · {{ wo.shiftName ?? '-' }} · {{ wo.machineCode }}</p>
              <p>{{ wo.partNumber }} · <span class="font-medium text-default tabular-nums">{{ formatNumber(wo.plannedQty) }} pcs</span></p>
            </div>
            <div class="flex shrink-0 gap-1">
              <UButton
                v-if="primaryAction(wo)"
                :label="primaryAction(wo).label"
                :icon="primaryAction(wo).icon"
                variant="soft"
                :disabled="busy || bulkRunning"
                @click="onAction(wo, primaryAction(wo))"
              />
              <UDropdownMenu :items="rowMenu(wo)" :content="{ align: 'end' }">
                <UButton
                  icon="i-lucide-ellipsis-vertical"
                  color="neutral"
                  variant="ghost"
                  :aria-label="`Menu ${wo.number}`"
                />
              </UDropdownMenu>
            </div>
          </div>
        </UCard>
      </div>

      <!-- Bilah aksi massal menempel di bawah selama ada yang dipilih -->
      <div
        v-if="selectedCount"
        class="sticky bottom-0 z-10 mx-auto flex items-center gap-2 rounded-lg bg-default p-2 shadow-lg ring ring-default"
      >
        <span class="px-2 text-sm font-medium whitespace-nowrap text-highlighted">{{ selectedCount }} WO dipilih</span>
        <USeparator orientation="vertical" class="h-6" />
        <UButton
          v-for="group in bulkGroups"
          :key="group.key"
          :label="group.label"
          icon="i-lucide-check"
          size="sm"
          :loading="bulkRunning"
          @click="runBulk(group)"
        />
        <UButton
          icon="i-lucide-x"
          size="sm"
          color="neutral"
          variant="ghost"
          aria-label="Batal pilih"
          :disabled="bulkRunning"
          @click="rowSelection = {}"
        />
      </div>

      <ListFooter
        v-if="!error"
        v-model:page="page"
        v-model:limit="limit"
        :total="meta.total"
        noun="work order"
      />
    </template>
  </UDashboardPanel>

  <ReasonModal
    v-model:open="reasonOpen"
    :title="`${pending?.action.label ?? ''} ${pending?.wo.number ?? ''}`"
    :confirm-label="pending?.action.label"
    :loading="busy"
    @confirm="reason => runAction(pending.wo, pending.action, reason)"
  />

  <UModal
    v-model:open="createOpen"
    title="Tambah draft work order"
    description="Draft baru perlu diajukan dan disetujui sebelum bisa dikerjakan."
    :ui="{ footer: 'justify-end' }"
  >
    <template #body>
      <UAlert
        v-if="optionsError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Masterdata gagal dimuat"
        :description="optionsError"
      />
      <UForm
        v-else
        id="draft-form"
        ref="draftForm"
        :state="draft"
        :schema="draftSchema"
        class="grid gap-4 sm:grid-cols-2"
        @submit="createDraft"
      >
        <UFormField name="productionDate" label="Tanggal produksi" required>
          <DatePicker v-model="draft.productionDate" class="w-full" />
        </UFormField>
        <UFormField name="shiftId" label="Shift" required>
          <USelect
            v-model="draft.shiftId"
            :items="shifts"
            value-key="value"
            placeholder="Pilih shift"
            :loading="loadingOptions"
            class="w-full"
          />
        </UFormField>
        <UFormField
          name="machineId"
          label="Mesin"
          required
          class="sm:col-span-2"
        >
          <USelectMenu
            v-model="draft.machineId"
            :items="machines"
            value-key="value"
            placeholder="Pilih mesin"
            :loading="loadingOptions"
            class="w-full"
            @update:model-value="draft.itemId = undefined"
          />
        </UFormField>
        <UFormField
          name="itemId"
          label="Part"
          :help="draft.machineId && !machineItems.length ? 'Belum ada part yang terdaftar di mesin ini.' : undefined"
          required
          class="sm:col-span-2"
        >
          <USelectMenu
            v-model="draft.itemId"
            :items="machineItems"
            value-key="value"
            :placeholder="draft.machineId ? 'Pilih part' : 'Pilih mesin lebih dulu'"
            :disabled="!draft.machineId"
            class="w-full"
          />
        </UFormField>
        <UFormField name="planQty" label="Jumlah rencana (pcs)" required>
          <UInputNumber v-model="draft.planQty" :min="1" class="w-full" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        label="Batal"
        color="neutral"
        variant="outline"
        @click="createOpen = false"
      />
      <UButton
        type="submit"
        form="draft-form"
        label="Simpan draft"
        :loading="savingDraft"
        :disabled="loadingOptions || Boolean(optionsError)"
      />
    </template>
  </UModal>

  <UModal
    v-model:open="generateOpen"
    title="Bentuk WO dari rencana bulanan"
    description="Satu WO Draft dibuat untuk setiap baris rencana pada tanggal itu. Baris yang sudah punya WO dilewati."
    :ui="{ footer: 'justify-end' }"
  >
    <template #body>
      <UFormField label="Tanggal produksi" required>
        <DatePicker v-model="generateDate" class="w-full" />
      </UFormField>
    </template>
    <template #footer>
      <UButton
        label="Batal"
        color="neutral"
        variant="outline"
        @click="generateOpen = false"
      />
      <UButton
        label="Bentuk WO"
        icon="i-lucide-calendar-plus"
        :disabled="!generateDate"
        :loading="generating"
        @click="generate"
      />
    </template>
  </UModal>
</template>
