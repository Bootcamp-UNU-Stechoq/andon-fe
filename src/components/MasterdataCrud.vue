<script setup>
/*
 * Daftar, cari, filter, tambah, ubah, dan nonaktifkan satu jenis masterdata,
 * seluruhnya dari MASTERDATA_CONFIG. Halaman masterdata/*.vue hanya memilih
 * konfigurasinya.
 */
import { computed, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { createMasterdataApi } from '../api/masterdata'
import { listOptions } from '../api/lookups'
import { useConfirm } from '../composables/useConfirm'
import { ALL, useCrudList } from '../composables/useCrudList'
import { useAuthStore } from '../stores/auth'
import { formatNumber } from '../utils/format'
import ActiveBadge from './ActiveBadge.vue'
import ListFooter from './ListFooter.vue'
import LoadError from './LoadError.vue'
import MasterdataForm from './MasterdataForm.vue'
import PageNavbar from './PageNavbar.vue'

const props = defineProps({
  config: {
    type: Object,
    required: true
  }
})

const auth = useAuthStore()
const toast = useToast()
const router = useRouter()
const confirm = useConfirm()
const fields = props.config.fields
const api = createMasterdataApi(props.config.resource, fields.map(field => field.key))
const { rows, meta, loading, error, reload, page, limit, search, filters } = useCrudList(
  api.list,
  { filters: { active: ALL, ...(props.config.roleFilter ? { roleId: ALL } : {}) } }
)

const statusOptions = [
  { label: 'Semua status', value: ALL },
  { label: 'Aktif', value: 'true' },
  { label: 'Nonaktif', value: 'false' }
]
const columns = [
  ...fields
    .filter(field => field.table !== false)
    .map(field => ({
      accessorKey: field.key,
      header: field.label,
      ...(field.type === 'number' ? { meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } } : {})
    })),
  { accessorKey: 'isActive', header: 'Status' },
  { id: 'actions', header: '', meta: { class: { td: 'text-end' } } }
]
const lookupOptions = reactive({})
const lookupError = ref(null)
const editor = useTemplateRef('editor')

// Hanya mesin yang punya halaman detail (relasi mesin dan item)
const detailPath = props.config.resource === '/machines' ? row => `/masterdata/machines/${row.id}` : null
const isUsers = props.config.resource === '/users'
const labelOf = row => row.name ?? row.partName ?? row.code

const isFiltered = computed(() => Boolean(search.value) || Object.values(filters).some(value => value !== ALL))

function resetFilters() {
  search.value = ''
  for (const key of Object.keys(filters)) filters[key] = ALL
}

function toastError(err, title) {
  toast.add({
    title: title ?? err.message,
    description: title ? err.message : undefined,
    color: 'error',
    icon: 'i-lucide-circle-alert'
  })
}

onMounted(async () => {
  const lookups = fields.filter(field => field.lookup)
  try {
    await Promise.all(lookups.map(async (field) => {
      const label = row => row.code ?? row.partNumber ?? row.name
      lookupOptions[field.key] = await listOptions(field.lookup, label, { activeOnly: false })
    }))
  } catch (err) {
    lookupError.value = err
  }
})

async function setActive(row, isActive) {
  try {
    await api.setActive(row.id, isActive)
    toast.add({
      title: `${labelOf(row)} ${isActive ? 'diaktifkan' : 'dinonaktifkan'}`,
      color: 'success',
      icon: 'i-lucide-check'
    })
    await reload()
    return true
  } catch (err) {
    toastError(err, `${labelOf(row)} gagal diubah`)
    return false
  }
}

// Menonaktifkan memengaruhi pengguna lain (pilihan hilang dari form), jadi
// dikonfirmasi. Mengaktifkan kembali tidak merugikan siapa pun.
function toggleActive(row) {
  if (!row.isActive) return setActive(row, true)
  return confirm({
    title: `Nonaktifkan ${labelOf(row)}?`,
    description: isUsers
      ? 'Pengguna ini langsung dikeluarkan dan tidak bisa masuk lagi sampai diaktifkan kembali.'
      : 'Data lama tetap tersimpan, tetapi tidak bisa dipilih lagi untuk transaksi baru.',
    confirmLabel: 'Nonaktifkan',
    action: () => setActive(row, false)
  })
}

function rowMenu(row) {
  const canWrite = auth.can('masterdata:write')
  return [
    [
      detailPath && { label: 'Lihat detail', icon: 'i-lucide-eye', to: detailPath(row) },
      canWrite && { label: 'Ubah', icon: 'i-lucide-pencil', onSelect: () => editor.value?.openEdit(row) }
    ].filter(Boolean),
    canWrite
      ? [row.isActive
          ? { label: 'Nonaktifkan', icon: 'i-lucide-circle-minus', color: 'error', onSelect: () => toggleActive(row) }
          : { label: 'Aktifkan', icon: 'i-lucide-circle-check', onSelect: () => toggleActive(row) }]
      : []
  ].filter(group => group.length > 0)
}

// Klik baris: detail bila ada, selain itu form ubah
const onRowSelect = computed(() => {
  if (detailPath) return (_event, row) => router.push(detailPath(row.original))
  if (auth.can('masterdata:write')) return (_event, row) => editor.value?.openEdit(row.original)
  return undefined
})

// Isi satu field untuk kartu ponsel dan kolom enum
function display(field, row) {
  const value = row[field.key]
  if (field.type === 'multi-select') return selectedLabels(field.key, value)
  if (field.lookup) return selectedLabel(field.key, value)
  if (field.optionLabels) return field.optionLabels[value] ?? value ?? '-'
  if (field.type === 'number') return formatNumber(value, { digits: Number.isInteger(value) ? 0 : 1 })
  return value || '-'
}

// Kartu ponsel: dua field pertama menjadi judul, sisanya di bawahnya
const cardFields = fields.filter(field => field.table !== false)
const enumFields = fields.filter(field => field.optionLabels)
const relationFields = fields.filter(field => field.type === 'multi-select')
const BADGE_LIMIT = 4

function selectedLabel(key, value) {
  return lookupOptions[key]?.find(option => option.value === value)?.label ?? '-'
}

function labelsOf(key, values) {
  return (values ?? []).map(value => selectedLabel(key, value))
}

function selectedLabels(key, values) {
  return (values ?? []).map(value => selectedLabel(key, value)).join(', ') || '-'
}
</script>

<template>
  <UDashboardPanel :id="`masterdata-${config.resource.slice(1)}`">
    <template #header>
      <PageNavbar :title="config.title">
        <UButton
          v-if="auth.can('masterdata:write')"
          icon="i-lucide-plus"
          :label="`Tambah ${config.singular}`"
          :aria-label="`Tambah ${config.singular}`"
          :ui="{ label: 'hidden sm:inline' }"
          @click="editor?.openCreate()"
        />
      </PageNavbar>
    </template>

    <template #body>
      <UAlert
        v-if="config.notice"
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        :description="config.notice"
      />

      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="`Cari ${config.title.toLowerCase()}…`"
          :aria-label="`Cari ${config.title.toLowerCase()}`"
          class="w-full sm:w-72"
        />
        <USelect
          v-model="filters.active"
          :items="statusOptions"
          aria-label="Filter status"
          class="min-w-0 flex-1 sm:w-40 sm:flex-none"
        />
        <USelect
          v-if="config.roleFilter"
          v-model="filters.roleId"
          :items="[{ label: 'Semua peran', value: ALL }, ...(lookupOptions.roleId ?? []).map(option => ({ ...option, value: String(option.value) }))]"
          value-key="value"
          aria-label="Filter peran"
          class="min-w-0 flex-1 sm:w-40 sm:flex-none"
        />
        <UButton
          v-if="isFiltered"
          label="Atur ulang"
          icon="i-lucide-rotate-ccw"
          color="neutral"
          variant="ghost"
          @click="resetFilters"
        />
      </div>

      <LoadError
        v-if="lookupError"
        title="Pilihan form gagal dimuat"
        :error="lookupError"
        :retry="false"
      />
      <LoadError
        v-if="error"
        :title="`${config.title} gagal dimuat`"
        :error="error"
        @retry="reload"
      />

      <UTable
        v-else
        :data="rows"
        :columns="columns"
        :loading="loading"
        :on-select="onRowSelect"
        class="hidden shrink-0 md:block"
        :ui="{ tr: 'data-[selectable=true]:cursor-pointer' }"
      >
        <template #line-header="{ column }">
          <UButton
            label="Lini produksi"
            color="neutral"
            variant="ghost"
            class="-mx-2.5"
            :trailing-icon="{ asc: 'i-lucide-arrow-up-narrow-wide', desc: 'i-lucide-arrow-down-wide-narrow' }[column.getIsSorted()] ?? 'i-lucide-arrow-up-down'"
            @click="column.getToggleSortingHandler()?.($event)"
          />
        </template>
        <template #code-cell="{ row }">
          <ULink
            v-if="detailPath"
            :to="detailPath(row.original)"
            class="font-medium text-highlighted hover:underline"
            @click.stop
          >
            {{ row.original.code }}
          </ULink>
          <span v-else class="font-medium text-highlighted">{{ row.original.code }}</span>
        </template>
        <template #partNumber-cell="{ row }">
          <span class="font-medium text-highlighted">{{ row.original.partNumber }}</span>
        </template>
        <template #name-cell="{ row }">
          <UUser
            v-if="isUsers"
            :name="row.original.name"
            :description="row.original.email"
            :avatar="{ alt: row.original.name }"
          />
          <template v-else>
            {{ row.original.name }}
          </template>
        </template>
        <template #roleId-cell="{ row }">
          <UBadge :label="selectedLabel('roleId', row.original.roleId)" color="neutral" variant="outline" />
        </template>
        <template v-for="field in relationFields" :key="field.key" #[`${field.key}-cell`]="{ row }">
          <span v-if="!row.original[field.key]?.length">-</span>
          <div v-else class="flex max-w-72 flex-wrap gap-1">
            <UBadge
              v-for="label in labelsOf(field.key, row.original[field.key]).slice(0, BADGE_LIMIT)"
              :key="label"
              :label="label"
              color="neutral"
              variant="outline"
            />
            <UTooltip
              v-if="row.original[field.key].length > BADGE_LIMIT"
              :text="labelsOf(field.key, row.original[field.key]).slice(BADGE_LIMIT).join(', ')"
            >
              <UBadge :label="`+${row.original[field.key].length - BADGE_LIMIT}`" color="neutral" variant="soft" />
            </UTooltip>
          </div>
        </template>
        <template v-for="field in enumFields" :key="field.key" #[`${field.key}-cell`]="{ row }">
          {{ display(field, row.original) }}
        </template>
        <template #isActive-cell="{ row }">
          <ActiveBadge :active="row.original.isActive" />
        </template>

        <template #actions-cell="{ row }">
          <div v-if="rowMenu(row.original).length" @click.stop>
            <UDropdownMenu :items="rowMenu(row.original)" :content="{ align: 'end' }">
              <UButton
                icon="i-lucide-ellipsis-vertical"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="`Menu ${config.singular} ${labelOf(row.original)}`"
              />
            </UDropdownMenu>
          </div>
        </template>

        <template #empty>
          <UEmpty
            :icon="config.icon"
            :title="isFiltered ? `Tidak ada ${config.title.toLowerCase()} yang cocok` : `Belum ada ${config.title.toLowerCase()}`"
            :description="isFiltered ? 'Ubah kata kunci atau filter.' : 'Data yang ditambahkan akan tampil di sini.'"
            :actions="isFiltered ? [{ label: 'Atur ulang filter', icon: 'i-lucide-rotate-ccw', color: 'neutral', variant: 'outline', onClick: resetFilters }] : []"
            variant="naked"
          />
        </template>
      </UTable>

      <!-- Ponsel: satu data satu kartu -->
      <div v-if="!error" class="flex flex-col gap-3 md:hidden">
        <template v-if="loading && !rows.length">
          <USkeleton v-for="n in 4" :key="n" class="h-24" />
        </template>
        <UEmpty
          v-else-if="!rows.length"
          :icon="config.icon"
          :title="`Tidak ada ${config.title.toLowerCase()}`"
          variant="naked"
        />
        <UCard v-for="row in rows" :key="row.id" :ui="{ body: 'flex flex-col gap-3 p-4' }">
          <div class="flex items-start justify-between gap-2">
            <UUser
              v-if="isUsers"
              :name="row.name"
              :description="row.email"
              :avatar="{ alt: row.name }"
              class="min-w-0"
            />
            <component
              :is="detailPath ? 'RouterLink' : 'div'"
              v-else
              :to="detailPath?.(row)"
              class="min-w-0"
            >
              <p class="truncate font-medium text-highlighted">
                {{ display(cardFields[0], row) }}
              </p>
              <p class="truncate text-sm text-muted">
                {{ display(cardFields[1], row) }}
              </p>
            </component>
            <UDropdownMenu v-if="rowMenu(row).length" :items="rowMenu(row)" :content="{ align: 'end' }">
              <UButton
                icon="i-lucide-ellipsis-vertical"
                color="neutral"
                variant="ghost"
                class="-me-2 -mt-1"
                :aria-label="`Menu ${config.singular} ${labelOf(row)}`"
              />
            </UDropdownMenu>
          </div>
          <dl class="grid gap-1.5 text-sm">
            <div v-for="field in cardFields.slice(isUsers ? 1 : 2)" :key="field.key" class="flex justify-between gap-4">
              <dt class="shrink-0 text-muted">
                {{ field.label }}
              </dt>
              <dd class="min-w-0 text-end wrap-break-word">
                {{ display(field, row) }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-4">
              <dt class="text-muted">
                Status
              </dt>
              <dd><ActiveBadge :active="row.isActive" /></dd>
            </div>
          </dl>
        </UCard>
      </div>

      <ListFooter
        v-if="!error"
        v-model:page="page"
        v-model:limit="limit"
        :total="meta.total"
        :noun="config.singular"
      />
    </template>
  </UDashboardPanel>

  <MasterdataForm
    ref="editor"
    :config="config"
    :lookup-options="lookupOptions"
    @saved="reload"
  />
</template>
