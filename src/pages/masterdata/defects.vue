<script setup>
/*
 * Masterdata defect, disalin dari pola CRUD acuan pages/masterdata/shifts.vue.
 *
 * Pembagian tugas:
 *   api/defects.js           pemanggilan API dan penyesuaian bentuk data
 *   composables/useCrudList   daftar, paginasi, pencarian, dan filter + query URL
 *   utils/formErrors.js       error API → pesan di bawah field form
 *   halaman ini               merangkai semuanya dengan komponen Nuxt UI
 */
import { reactive, ref, useTemplateRef } from 'vue'
import { z } from 'zod'
import * as defectsApi from '../../api/defects'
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
  defectsApi.list,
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

async function toggleActive(defect, isActive) {
  togglingId.value = defect.id
  try {
    const updated = await defectsApi.setActive(defect.id, isActive)
    // Ganti satu baris tanpa mengubah array lama (tanpa mutasi)
    rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
    toast.add({
      title: isActive ? `Defect ${defect.code} diaktifkan` : `Defect ${defect.code} dinonaktifkan`,
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch (err) {
    toastError(err, `Defect ${defect.code} gagal diubah`)
  } finally {
    togglingId.value = null
  }
}

// ---------------------------------------------------------------------------
// 3. Form tambah dan ubah (satu modal untuk keduanya)
// ---------------------------------------------------------------------------

// Validasi di klien. Server tetap memvalidasi ulang; kode ganda hanya bisa
// diperiksa server karena butuh data defect lain.
const schema = z.object({
  code: z.string().trim().min(1, 'Kode defect wajib diisi').startsWith('DF-', 'Kode harus diawali DF-'),
  name: z.string().trim().min(1, 'Nama defect wajib diisi'),
  isActive: z.boolean()
})

// BE tidak menyebut field pada error 409, jadi halaman yang memetakan kode → field.
// Nama kode masih asumsi; cocokkan dengan OpenAPI BE.
const CONFLICT_FIELDS = {
  DEFECT_CODE_TAKEN: 'code'
}

// Defect baru langsung aktif; nonaktifkan lewat switch di tabel bila perlu
function emptyDefect() {
  return { code: '', name: '', isActive: true }
}

const form = useTemplateRef('form')
const modalOpen = ref(false)
const editingId = ref(null) // null = tambah, berisi id = ubah
const state = reactive(emptyDefect())
const saving = ref(false)

function openCreate() {
  editingId.value = null
  Object.assign(state, emptyDefect())
  modalOpen.value = true
}

function openEdit(defect) {
  editingId.value = defect.id
  // Hanya field form yang disalin, sehingga mengubah form tidak ikut
  // mengubah baris di tabel sebelum disimpan
  Object.assign(state, {
    code: defect.code,
    name: defect.name,
    isActive: defect.isActive
  })
  modalOpen.value = true
}

// Dipanggil UForm hanya bila schema lolos; event.data berisi hasil validasi
async function onSubmit(event) {
  saving.value = true

  try {
    if (editingId.value === null) {
      await defectsApi.create(event.data)
      toast.add({ title: 'Defect ditambahkan', color: 'success', icon: 'i-lucide-check' })
    } else {
      await defectsApi.update(editingId.value, event.data)
      toast.add({ title: 'Defect diperbarui', color: 'success', icon: 'i-lucide-check' })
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
  <UDashboardPanel id="defects">
    <template #header>
      <UDashboardNavbar title="Defect">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            v-if="auth.can('masterdata:write')"
            icon="i-lucide-plus"
            label="Tambah defect"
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
        title="Daftar defect gagal dimuat"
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
            :aria-label="`Ubah defect ${row.original.code}`"
            @click="openEdit(row.original)"
          />
        </template>

        <!-- Keadaan kosong: bedakan antara belum ada data dan hasil pencarian kosong -->
        <template #empty>
          <UEmpty
            icon="i-lucide-circle-x"
            :title="search || filters.active !== ALL ? 'Tidak ada defect yang cocok' : 'Belum ada defect'"
            :description="search || filters.active !== ALL ? 'Ubah kata kunci atau filter status.' : 'Defect yang ditambahkan akan tampil di sini.'"
            variant="naked"
          />
        </template>
      </UTable>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} defect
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
    :title="editingId === null ? 'Tambah defect' : 'Ubah defect'"
    description="Kode defect diawali DF-, misalnya DF-01."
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
          <UInput v-model="state.code" placeholder="Contoh: DF-01" class="w-full" />
        </UFormField>

        <UFormField label="Nama" name="name" required>
          <UInput v-model="state.name" placeholder="Contoh: Short shot" class="w-full" />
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
