<script setup>
/*
 * Masterdata setup produksi, disalin dari pola CRUD acuan pages/masterdata/shifts.vue.
 *
 * Pembagian tugas:
 *   api/productionSetups.js           pemanggilan API dan penyesuaian bentuk data
 *   composables/useCrudList   daftar, paginasi, pencarian, dan filter + query URL
 *   utils/formErrors.js       error API → pesan di bawah field form
 *   halaman ini               merangkai semuanya dengan komponen Nuxt UI
 */
import { reactive, ref, useTemplateRef } from 'vue'
import { z } from 'zod'
import * as productionSetupsApi from '../../api/productionSetups'
import { ALL, useCrudList } from '../../composables/useCrudList'
import { useAuthStore } from '../../stores/auth'
import { setFormErrors } from '../../utils/formErrors'

// Semua yang punya izin baca boleh membuka (diperiksa router/guards.js).
// Tombol tulis diperiksa terpisah dengan auth.can('masterdata:write').
definePage({ meta: { permission: 'masterdata:read' } })

const auth = useAuthStore()
const toast = useToast()

// Error yang tidak bisa ditempelkan ke field tampil sebagai toast.
// Untuk 403 FORBIDDEN, error.message = "Anda tidak berhak melakukan aksi ini".
function toastError(error, title) {
  toast.add({
    title: title ?? error.message,
    description: title ? error.message : undefined,
    color: 'error',
    icon: 'i-lucide-circle-alert'
  })
}

// ---------------------------------------------------------------------------
// 1. Daftar
// ---------------------------------------------------------------------------

const { rows, meta, loading, error, reload, page, search, filters } = useCrudList(
  productionSetupsApi.list,
  { filters: { active: ALL } }
)

// Nilai dikirim apa adanya sebagai parameter `active` ke BE
const statusOptions = [
  { label: 'Semua status', value: ALL },
  { label: 'Aktif', value: 'true' },
  { label: 'Nonaktif', value: 'false' }
]

const columns = [
  { accessorKey: 'code', header: 'Kode' },
  { accessorKey: 'name', header: 'Nama' },
  { accessorKey: 'isActive', header: 'Status' },
  { id: 'actions', header: '' }
]

// ---------------------------------------------------------------------------
// 2. Nonaktifkan / aktifkan dari baris tabel
// ---------------------------------------------------------------------------

// id baris yang sedang disimpan, untuk menampilkan loading pada switch-nya saja
const togglingId = ref(null)

async function toggleActive(setup, isActive) {
  togglingId.value = setup.id
  try {
    const updated = await productionSetupsApi.setActive(setup.id, isActive)
    // Ganti satu baris tanpa mengubah array lama (tanpa mutasi)
    rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
    toast.add({
      title: isActive ? `Setup produksi ${setup.code} diaktifkan` : `Setup produksi ${setup.code} dinonaktifkan`,
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch (err) {
    toastError(err, `Setup produksi ${setup.code} gagal diubah`)
  } finally {
    togglingId.value = null
  }
}

// ---------------------------------------------------------------------------
// 3. Form tambah dan ubah (satu modal untuk keduanya)
// ---------------------------------------------------------------------------

// Validasi di klien. Server tetap memvalidasi ulang; kode ganda hanya bisa
// diperiksa server karena butuh data setup produksi lain.
const schema = z.object({
  code: z.string().trim().min(1, 'Kode setup produksi wajib diisi').startsWith('ST-', 'Kode harus diawali ST-'),
  name: z.string().trim().min(1, 'Nama setup produksi wajib diisi'),
  isActive: z.boolean()
})

// BE tidak menyebut field pada error 409, jadi halaman yang memetakan kode → field.
// Nama kode masih asumsi; cocokkan dengan OpenAPI BE.
const CONFLICT_FIELDS = {
  PRODUCTION_SETUP_CODE_TAKEN: 'code'
}

// Setup produksi baru langsung aktif; nonaktifkan lewat switch di tabel bila perlu
function emptySetup() {
  return { code: '', name: '', isActive: true }
}

const form = useTemplateRef('form')
const modalOpen = ref(false)
const editingId = ref(null) // null = tambah, berisi id = ubah
const state = reactive(emptySetup())
const saving = ref(false)

function openCreate() {
  editingId.value = null
  Object.assign(state, emptySetup())
  modalOpen.value = true
}

function openEdit(setup) {
  editingId.value = setup.id
  // Hanya field form yang disalin, sehingga mengubah form tidak ikut
  // mengubah baris di tabel sebelum disimpan
  Object.assign(state, {
    code: setup.code,
    name: setup.name,
    isActive: setup.isActive
  })
  modalOpen.value = true
}

// Dipanggil UForm hanya bila schema lolos; event.data berisi hasil validasi
async function onSubmit(event) {
  saving.value = true

  try {
    if (editingId.value === null) {
      await productionSetupsApi.create(event.data)
      toast.add({ title: 'Setup produksi ditambahkan', color: 'success', icon: 'i-lucide-check' })
    } else {
      await productionSetupsApi.update(editingId.value, event.data)
      toast.add({ title: 'Setup produksi diperbarui', color: 'success', icon: 'i-lucide-check' })
    }
    modalOpen.value = false
    reload()
  } catch (err) {
    // 400 VALIDATION_ERROR dan 409 yang dikenal → pesan di bawah field terkait.
    // Selain itu (403, server mati, ...) → toast.
    if (!setFormErrors(form.value, err, CONFLICT_FIELDS)) toastError(err)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="production-setups">
    <template #header>
      <UDashboardNavbar title="Setup produksi">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            v-if="auth.can('masterdata:write')"
            icon="i-lucide-plus"
            label="Tambah setup produksi"
            @click="openCreate"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Cari kode atau nama…"
            class="w-full sm:w-64"
          />
          <USelect
            v-model="filters.active"
            :items="statusOptions"
            class="w-40"
          />
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <!-- Keadaan gagal: pesan yang bisa dipahami + tombol coba lagi -->
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Daftar setup produksi gagal dimuat"
        :description="error.message"
        :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', onClick: reload }]"
      />

      <!-- Keadaan memuat ditangani UTable lewat prop loading -->
      <UTable
        v-else
        :data="rows"
        :columns="columns"
        :loading="loading"
        class="shrink-0"
      >
        <template #code-cell="{ row }">
          <span class="font-medium tabular-nums">{{ row.original.code }}</span>
        </template>

        <template #isActive-cell="{ row }">
          <!-- Status selalu ditulis dengan teks, tidak hanya warna switch -->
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
            :aria-label="`Ubah setup produksi ${row.original.code}`"
            @click="openEdit(row.original)"
          />
        </template>

        <!-- Keadaan kosong: bedakan antara belum ada data dan hasil pencarian kosong -->
        <template #empty>
          <UEmpty
            icon="i-lucide-wrench"
            :title="search || filters.active !== ALL ? 'Tidak ada setup produksi yang cocok' : 'Belum ada setup produksi'"
            :description="search || filters.active !== ALL ? 'Ubah kata kunci atau filter status.' : 'Setup produksi yang ditambahkan akan tampil di sini.'"
            variant="naked"
          />
        </template>
      </UTable>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} setup produksi
        </p>
        <UPagination
          v-model:page="page"
          :total="meta.total"
          :items-per-page="meta.limit"
        />
      </div>
    </template>
  </UDashboardPanel>

  <UModal
    v-model:open="modalOpen"
    :title="editingId === null ? 'Tambah setup produksi' : 'Ubah setup produksi'"
    description="Kode setup produksi diawali ST-, misalnya ST-01."
  >
    <template #body>
      <UForm
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField label="Kode" name="code" required>
          <UInput v-model="state.code" placeholder="Contoh: ST-01" class="w-full" />
        </UFormField>

        <UFormField label="Nama" name="name" required>
          <UInput v-model="state.name" placeholder="Contoh: Ganti mold" class="w-full" />
        </UFormField>

        <UFormField name="isActive">
          <UCheckbox v-model="state.isActive" label="Aktif" />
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
