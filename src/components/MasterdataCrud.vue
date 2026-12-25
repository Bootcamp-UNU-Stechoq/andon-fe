<script setup>
import { onMounted, reactive, ref, useTemplateRef } from 'vue'
import { createMasterdataApi } from '../api/masterdata'
import { listOptions } from '../api/lookups'
import { ALL, useCrudList } from '../composables/useCrudList'
import { useAuthStore } from '../stores/auth'
import { formatNumber } from '../utils/format'
import FilterToolbar from './FilterToolbar.vue'
import MasterdataForm from './MasterdataForm.vue'

const props = defineProps({
  config: {
    type: Object,
    required: true
  }
})

const auth = useAuthStore()
const toast = useToast()
const fields = props.config.fields
const api = createMasterdataApi(props.config.resource, fields.map(field => field.key))
const { rows, meta, loading, error, reload, page, search, filters } = useCrudList(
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
    .map(field => ({ accessorKey: field.key, header: field.label })),
  { accessorKey: 'isActive', header: 'Status' },
  { id: 'actions', header: '' }
]
const lookupOptions = reactive({})
const lookupError = ref(null)
const editor = useTemplateRef('editor')
const togglingId = ref(null)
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

async function toggleActive(row, isActive) {
  togglingId.value = row.id
  try {
    await api.setActive(row.id, isActive)
    toast.add({
      title: `${props.config.title} ${row.name ?? row.partName} ${isActive ? 'diaktifkan' : 'dinonaktifkan'}`,
      color: 'success',
      icon: 'i-lucide-check'
    })
    await reload()
  } catch (err) {
    toastError(err, `${props.config.title} gagal diubah`)
  } finally {
    togglingId.value = null
  }
}

// Isi satu field untuk kartu ponsel dan kolom enum
function display(field, row) {
  const value = row[field.key]
  if (field.type === 'multi-select') return selectedLabels(field.key, value)
  if (field.lookup) return selectedLabel(field.key, value)
  if (field.optionLabels) return field.optionLabels[value] ?? value ?? '-'
  if (field.type === 'number') return formatNumber(value, { digits: Number.isInteger(value) ? 0 : 1 })
  return value || '-'
}

// Judul kartu: kode lalu nama; pengguna lebih dikenal dari namanya daripada NIK
const cardFields = fields.filter(field => field.table !== false)
if (props.config.resource === '/users') cardFields.sort((a, b) => (b.key === 'name') - (a.key === 'name'))
const enumFields = fields.filter(field => field.optionLabels)

function selectedLabel(key, value) {
  return lookupOptions[key]?.find(option => option.value === value)?.label ?? '-'
}

function selectedLabels(key, values) {
  return (values ?? []).map(value => selectedLabel(key, value)).join(', ') || '-'
}
</script>

<template>
  <UDashboardPanel :id="`masterdata-${config.resource.slice(1)}`">
    <template #header>
      <UDashboardNavbar :title="config.title">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton
            v-if="auth.can('masterdata:write')"
            icon="i-lucide-plus"
            :label="`Tambah ${config.singular}`"
            :aria-label="`Tambah ${config.singular}`"
            :ui="{ label: 'hidden sm:inline' }"
            @click="editor?.openCreate()"
          />
        </template>
      </UDashboardNavbar>

      <FilterToolbar>
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="`Cari ${config.title.toLowerCase()}…`"
          class="w-full sm:w-64"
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
      </FilterToolbar>
    </template>

    <template #body>
      <UAlert
        v-if="config.notice"
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        :description="config.notice"
      />
      <UAlert
        v-if="lookupError"
        color="error"
        variant="subtle"
        title="Pilihan form gagal dimuat"
        :description="lookupError.message"
      />
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="`${config.title} gagal dimuat`"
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
        <template #line-header="{ column }">
          <UButton
            label="Lini produksi"
            color="neutral"
            variant="ghost"
            :icon="{ asc: 'i-lucide-arrow-up', desc: 'i-lucide-arrow-down' }[column.getIsSorted()] ?? 'i-lucide-arrow-up-down'"
            @click="column.getToggleSortingHandler()?.($event)"
          />
        </template>
        <template #code-cell="{ row }">
          <ULink
            v-if="config.resource === '/machines'"
            :to="`/masterdata/machines/${row.original.id}`"
            class="font-medium underline"
          >
            {{ row.original.code }}
          </ULink>
          <span v-else>{{ row.original.code }}</span>
        </template>
        <template #roleId-cell="{ row }">
          {{ selectedLabel('roleId', row.original.roleId) }}
        </template>
        <template #machineIds-cell="{ row }">
          {{ selectedLabels('machineIds', row.original.machineIds) }}
        </template>
        <template #itemIds-cell="{ row }">
          {{ selectedLabels('itemIds', row.original.itemIds) }}
        </template>
        <template v-for="field in enumFields" :key="field.key" #[`${field.key}-cell`]="{ row }">
          {{ display(field, row.original) }}
        </template>
        <template #isActive-cell="{ row }">
          <USwitch
            v-if="auth.can('masterdata:write')"
            :model-value="row.original.isActive"
            :label="row.original.isActive ? 'Aktif' : 'Nonaktif'"
            :loading="togglingId === row.original.id"
            :disabled="togglingId === row.original.id"
            @update:model-value="value => toggleActive(row.original, value)"
          />
          <UBadge
            v-else
            :label="row.original.isActive ? 'Aktif' : 'Nonaktif'"
            :color="row.original.isActive ? 'success' : 'neutral'"
            variant="subtle"
          />
        </template>

        <template #actions-cell="{ row }">
          <UButton
            v-if="auth.can('masterdata:write')"
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
            :aria-label="`Ubah ${config.singular} ${row.original.name ?? row.original.partName ?? row.original.email}`"
            @click="editor?.openEdit(row.original)"
          />
        </template>

        <template #empty>
          <UEmpty
            :icon="config.icon"
            :title="search || filters.active !== ALL ? `Tidak ada ${config.title.toLowerCase()} yang cocok` : `Belum ada ${config.title.toLowerCase()}`"
            description="Ubah kata kunci atau filter, atau tambahkan data baru."
            variant="naked"
          />
        </template>
      </UTable>

      <!-- Ponsel: satu data satu kartu. Dua field pertama jadi judul, sisanya di bawah -->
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
        <article v-for="row in rows" :key="row.id" class="flex flex-col gap-2 rounded-lg p-3 ring ring-default">
          <div class="flex items-start justify-between gap-2">
            <component
              :is="config.resource === '/machines' ? 'RouterLink' : 'div'"
              :to="config.resource === '/machines' ? `/masterdata/machines/${row.id}` : undefined"
              class="min-w-0"
            >
              <p class="truncate font-medium text-highlighted">
                {{ display(cardFields[0], row) }}
              </p>
              <p class="truncate text-sm text-muted">
                {{ display(cardFields[1], row) }}
              </p>
            </component>
            <UButton
              v-if="auth.can('masterdata:write')"
              icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              :aria-label="`Ubah ${config.singular} ${row.name ?? row.partName ?? row.email}`"
              @click="editor?.openEdit(row)"
            />
          </div>
          <dl v-if="cardFields.length > 2" class="grid gap-1 text-sm">
            <div v-for="field in cardFields.slice(2)" :key="field.key" class="flex justify-between gap-4">
              <dt class="shrink-0 text-muted">
                {{ field.label }}
              </dt>
              <dd class="min-w-0 text-right wrap-break-word">
                {{ display(field, row) }}
              </dd>
            </div>
          </dl>
          <USwitch
            v-if="auth.can('masterdata:write')"
            :model-value="row.isActive"
            :label="row.isActive ? 'Aktif' : 'Nonaktif'"
            :loading="togglingId === row.id"
            :disabled="togglingId === row.id"
            @update:model-value="value => toggleActive(row, value)"
          />
          <UBadge
            v-else
            :label="row.isActive ? 'Aktif' : 'Nonaktif'"
            :color="row.isActive ? 'success' : 'neutral'"
            variant="subtle"
            class="self-start"
          />
        </article>
      </div>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} {{ config.title.toLowerCase() }}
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

  <MasterdataForm
    ref="editor"
    :config="config"
    :lookup-options="lookupOptions"
    @saved="reload"
  />
</template>
