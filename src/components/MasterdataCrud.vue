<script setup>
import { computed, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { z } from 'zod'
import { createMasterdataApi } from '../api/masterdata'
import { listOptions } from '../api/lookups'
import { ALL, useCrudList } from '../composables/useCrudList'
import { useAuthStore } from '../stores/auth'
import { CONFLICT_FIELDS } from '../config/masterdata'
import { setFormErrors } from '../utils/formErrors'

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
const schema = computed(() => z.object(Object.fromEntries(fields.map((field) => {
  let fieldSchema
  if (field.options) {
    fieldSchema = z.enum(field.options, { error: `Pilih ${field.label.toLowerCase()}` })
  } else if (field.type === 'number') {
    fieldSchema = z.number({ error: `${field.label} wajib diisi` }).positive(`${field.label} harus lebih besar dari 0`)
    if (field.integer) fieldSchema = fieldSchema.int('Harus bilangan bulat')
  } else if (field.type === 'select') {
    fieldSchema = z.number({ error: `${field.label} wajib dipilih` }).int()
  } else if (field.type === 'multi-select') {
    fieldSchema = z.array(z.number().int())
  } else if (field.type === 'password') {
    fieldSchema = editingId.value === null
      ? z.string().min(8, 'Kata sandi minimal 8 karakter')
      : z.string().refine(value => !value || value.length >= 8, 'Kata sandi minimal 8 karakter')
  } else {
    fieldSchema = z.string().trim()
    if (!field.optional) fieldSchema = fieldSchema.min(1, `${field.label} wajib diisi`)
    if (field.pattern) fieldSchema = fieldSchema.regex(field.pattern, `Format ${field.label.toLowerCase()} tidak valid`)
  }
  return [field.key, fieldSchema]
}))))

const lookupOptions = reactive({})
const lookupError = ref(null)
const form = useTemplateRef('form')
const modalOpen = ref(false)
const editingId = ref(null)
const saving = ref(false)
const togglingId = ref(null)
function defaultValue(field) {
  if (field.type === 'number') return 1
  if (field.type === 'multi-select') return []
  if (field.type === 'select') return null
  return ''
}

const state = reactive(Object.fromEntries(fields.map(field => [field.key, defaultValue(field)])))
const modalTitle = computed(() => `${editingId.value === null ? 'Tambah' : 'Ubah'} ${props.config.singular}`)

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

function openCreate() {
  editingId.value = null
  for (const field of fields) {
    state[field.key] = defaultValue(field)
  }
  modalOpen.value = true
}

function openEdit(row) {
  editingId.value = row.id
  for (const field of fields) {
    state[field.key] = field.type === 'password' ? '' : (row[field.key] ?? defaultValue(field))
  }
  modalOpen.value = true
}

async function onSubmit(event) {
  saving.value = true
  try {
    if (editingId.value === null) {
      await api.create(event.data)
      toast.add({ title: `${props.config.title} ditambahkan`, color: 'success', icon: 'i-lucide-check' })
    } else {
      await api.update(editingId.value, event.data)
      toast.add({ title: `${props.config.title} diperbarui`, color: 'success', icon: 'i-lucide-check' })
    }
    modalOpen.value = false
    await reload()
  } catch (err) {
    if (!setFormErrors(form.value, err, CONFLICT_FIELDS)) toastError(err)
  } finally {
    saving.value = false
  }
}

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
            @click="openCreate"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            :placeholder="`Cari ${config.title.toLowerCase()}…`"
            class="w-full sm:w-64"
          />
          <USelect v-model="filters.active" :items="statusOptions" class="w-40" />
          <USelect
            v-if="config.roleFilter"
            v-model="filters.roleId"
            :items="[{ label: 'Semua peran', value: ALL }, ...(lookupOptions.roleId ?? []).map(option => ({ ...option, value: String(option.value) }))]"
            value-key="value"
            class="w-40"
          />
        </template>
      </UDashboardToolbar>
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
        class="shrink-0"
      >
        <template #roleId-cell="{ row }">
          {{ selectedLabel('roleId', row.original.roleId) }}
        </template>
        <template #machineIds-cell="{ row }">
          {{ selectedLabels('machineIds', row.original.machineIds) }}
        </template>
        <template #itemIds-cell="{ row }">
          {{ selectedLabels('itemIds', row.original.itemIds) }}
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
            @click="openEdit(row.original)"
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

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} {{ config.title.toLowerCase() }}
        </p>
        <UPagination v-model:page="page" :total="meta.total" :items-per-page="meta.limit" />
      </div>
    </template>
  </UDashboardPanel>

  <UModal v-model:open="modalOpen" :title="modalTitle">
    <template #body>
      <UForm
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField
          v-for="field in fields"
          :key="field.key"
          :label="field.label"
          :name="field.key"
          :required="!field.optional && field.type !== 'multi-select' && (field.type !== 'password' || editingId === null)"
        >
          <UInput
            v-if="!field.type || ['email', 'password'].includes(field.type)"
            v-model="state[field.key]"
            :type="field.type ?? 'text'"
            :placeholder="field.placeholder"
            :disabled="field.readonlyOnEdit && editingId !== null"
            class="w-full"
          />
          <UInputNumber
            v-else-if="field.type === 'number'"
            v-model="state[field.key]"
            :min="field.integer ? 1 : 0.01"
            :step="field.integer ? 1 : 0.1"
            class="w-full"
          />
          <USelect
            v-else-if="field.type === 'select'"
            v-model="state[field.key]"
            :items="field.options ?? lookupOptions[field.key] ?? []"
            value-key="value"
            :placeholder="`Pilih ${field.label.toLowerCase()}`"
            class="w-full"
          />
          <USelectMenu
            v-else-if="field.type === 'multi-select'"
            v-model="state[field.key]"
            :items="lookupOptions[field.key] ?? []"
            value-key="value"
            multiple
            :placeholder="`Pilih ${field.label.toLowerCase()}`"
            class="w-full"
          />
        </UFormField>

        <div class="flex justify-end gap-2">
          <UButton
            label="Batal"
            color="neutral"
            variant="outline"
            @click="modalOpen = false"
          />
          <UButton type="submit" label="Simpan" :loading="saving" />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
