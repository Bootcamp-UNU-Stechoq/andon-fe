<script setup>
import { onMounted, reactive, ref, useTemplateRef } from 'vue'
import { z } from 'zod'
import { listOptions } from '../api/lookups'
import * as workOrdersApi from '../api/workOrders'
import { ALL, useCrudList } from '../composables/useCrudList'
import { useAuthStore } from '../stores/auth'
import { setFormErrors } from '../utils/formErrors'

definePage({ meta: { permission: 'workorder:read' } })

const auth = useAuthStore()
const toast = useToast()
const { rows, meta, loading, error, reload, page, search, filters } = useCrudList(
  workOrdersApi.list,
  { filters: { status: ALL } }
)

const statusOptions = [
  { label: 'Semua status', value: ALL },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Disetujui', value: 'APPROVED' }
]
const columns = [
  { accessorKey: 'number', header: 'Nomor' },
  { accessorKey: 'productionDate', header: 'Tanggal produksi' },
  { id: 'machine', header: 'Mesin' },
  { id: 'item', header: 'Item' },
  { accessorKey: 'planQty', header: 'Qty rencana' },
  { accessorKey: 'status', header: 'Status' },
  { id: 'actions', header: '' }
]
const schema = z.object({
  productionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal produksi wajib diisi'),
  machineId: z.number({ error: 'Mesin wajib dipilih' }).int().positive(),
  itemId: z.number({ error: 'Item wajib dipilih' }).int().positive(),
  planQty: z.number({ error: 'Qty rencana wajib diisi' }).int('Qty harus bilangan bulat').positive('Qty harus lebih besar dari 0')
})

const machineOptions = ref([])
const itemOptions = ref([])
const optionsError = ref(null)
const form = useTemplateRef('form')
const modalOpen = ref(false)
const confirmOpen = ref(false)
const editingId = ref(null)
const selectedForDelete = ref(null)
const saving = ref(false)
const approvingId = ref(null)
const deleting = ref(false)
const state = reactive({ productionDate: new Date().toISOString().slice(0, 10), machineId: null, itemId: null, planQty: 1 })

onMounted(async () => {
  try {
    const [machines, items] = await Promise.all([
      listOptions('/machines', row => `${row.code} · ${row.name}`),
      listOptions('/items', row => `${row.partNumber} · ${row.partName}`)
    ])
    machineOptions.value = machines
    itemOptions.value = items
  } catch (err) {
    optionsError.value = err
  }
})

function toastError(err, title) {
  toast.add({
    title: title ?? err.message,
    description: title ? err.message : undefined,
    color: 'error',
    icon: 'i-lucide-circle-alert'
  })
}

function openCreate() {
  editingId.value = null
  Object.assign(state, {
    productionDate: new Date().toISOString().slice(0, 10),
    machineId: machineOptions.value[0]?.value ?? null,
    itemId: itemOptions.value[0]?.value ?? null,
    planQty: 1
  })
  modalOpen.value = true
}

function openEdit(workOrder) {
  editingId.value = workOrder.id
  Object.assign(state, {
    productionDate: workOrder.productionDate,
    machineId: workOrder.machineId,
    itemId: workOrder.itemId,
    planQty: workOrder.planQty
  })
  modalOpen.value = true
}

async function onSubmit(event) {
  saving.value = true
  try {
    if (editingId.value === null) {
      await workOrdersApi.create(event.data)
      toast.add({ title: 'Work order dibuat sebagai draft', color: 'success', icon: 'i-lucide-check' })
    } else {
      await workOrdersApi.update(editingId.value, event.data)
      toast.add({ title: 'Work order diperbarui', color: 'success', icon: 'i-lucide-check' })
    }
    modalOpen.value = false
    await reload()
  } catch (err) {
    if (!setFormErrors(form.value, err)) toastError(err)
  } finally {
    saving.value = false
  }
}

async function approve(workOrder) {
  approvingId.value = workOrder.id
  try {
    const updated = await workOrdersApi.approve(workOrder.id)
    rows.value = rows.value.map(row => row.id === updated.id ? updated : row)
    toast.add({ title: 'Work order disetujui', color: 'success', icon: 'i-lucide-check' })
  } catch (err) {
    toastError(err, 'Work order gagal disetujui')
  } finally {
    approvingId.value = null
  }
}

function askDelete(workOrder) {
  selectedForDelete.value = workOrder
  confirmOpen.value = true
}

async function removeWorkOrder() {
  deleting.value = true
  try {
    await workOrdersApi.remove(selectedForDelete.value.id)
    confirmOpen.value = false
    toast.add({ title: 'Work order draft dihapus', color: 'success', icon: 'i-lucide-check' })
    await reload()
  } catch (err) {
    toastError(err, 'Work order gagal dihapus')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="work-orders">
    <template #header>
      <UDashboardNavbar title="Work Order">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton
            v-if="auth.can('workorder:write')"
            icon="i-lucide-plus"
            label="Buat work order"
            :disabled="machineOptions.length === 0 || itemOptions.length === 0"
            @click="openCreate"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Cari nomor, mesin, atau item…"
            class="w-full sm:w-72"
          />
          <USelect v-model="filters.status" :items="statusOptions" class="w-40" />
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <UAlert
        v-if="optionsError"
        color="error"
        variant="subtle"
        title="Pilihan mesin dan item gagal dimuat"
        :description="optionsError.message"
      />
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Work order gagal dimuat"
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
        <template #machine-cell="{ row }">
          {{ row.original.machine?.code }} · {{ row.original.machine?.name }}
        </template>
        <template #item-cell="{ row }">
          {{ row.original.item?.partNumber }} · {{ row.original.item?.partName }}
        </template>
        <template #status-cell="{ row }">
          <UBadge
            :label="row.original.status === 'APPROVED' ? 'Disetujui' : 'Draft'"
            :color="row.original.status === 'APPROVED' ? 'success' : 'neutral'"
            variant="subtle"
          />
        </template>
        <template #actions-cell="{ row }">
          <div class="flex items-center justify-end gap-1">
            <UButton
              v-if="row.original.status === 'DRAFT' && auth.can('workorder:write')"
              icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              :aria-label="`Ubah ${row.original.number}`"
              @click="openEdit(row.original)"
            />
            <UButton
              v-if="row.original.status === 'DRAFT' && auth.can('workorder:approve')"
              icon="i-lucide-check"
              color="success"
              variant="ghost"
              :aria-label="`Setujui ${row.original.number}`"
              :loading="approvingId === row.original.id"
              @click="approve(row.original)"
            />
            <UButton
              v-if="row.original.status === 'DRAFT' && auth.can('workorder:write')"
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              :aria-label="`Hapus ${row.original.number}`"
              @click="askDelete(row.original)"
            />
          </div>
        </template>
        <template #empty>
          <UEmpty
            icon="i-lucide-clipboard-list"
            :title="search || filters.status !== ALL ? 'Tidak ada work order yang cocok' : 'Belum ada work order'"
            description="Ubah kata kunci atau filter, atau buat work order baru."
            variant="naked"
          />
        </template>
      </UTable>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} work order
        </p>
        <UPagination v-model:page="page" :total="meta.total" :items-per-page="meta.limit" />
      </div>
    </template>
  </UDashboardPanel>

  <UModal v-model:open="modalOpen" :title="editingId === null ? 'Buat work order' : 'Ubah work order draft'">
    <template #body>
      <UForm
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField label="Tanggal produksi" name="productionDate" required>
          <UInput
            v-model="state.productionDate"
            type="date"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Mesin" name="machineId" required>
          <USelect
            v-model="state.machineId"
            :items="machineOptions"
            value-key="value"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Item" name="itemId" required>
          <USelect
            v-model="state.itemId"
            :items="itemOptions"
            value-key="value"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Qty rencana" name="planQty" required>
          <UInputNumber
            v-model="state.planQty"
            :min="1"
            :step="1"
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
          <UButton type="submit" label="Simpan sebagai draft" :loading="saving" />
        </div>
      </UForm>
    </template>
  </UModal>

  <UModal v-model:open="confirmOpen" title="Hapus work order draft">
    <template #body>
      <p class="text-sm text-muted">
        Work order {{ selectedForDelete?.number }} akan dihapus permanen. Work order yang sudah disetujui atau memiliki sesi shift tidak dapat dihapus.
      </p>
      <div class="mt-4 flex justify-end gap-2">
        <UButton
          label="Batal"
          color="neutral"
          variant="outline"
          @click="confirmOpen = false"
        />
        <UButton
          label="Hapus draft"
          color="error"
          :loading="deleting"
          @click="removeWorkOrder"
        />
      </div>
    </template>
  </UModal>
</template>
