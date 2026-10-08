<script setup>
/*
 * CRUD ACUAN: halaman ini adalah pola yang disalin untuk masterdata lain
 * (user, role, item, machine, abnormality, production setup, defect).
 *
 * Pembagian tugas:
 *   api/shifts.js             pemanggilan API dan penyesuaian bentuk data
 *   composables/useCrudList   daftar, paginasi, pencarian, dan filter + query URL
 *   utils/formErrors.js       error API → pesan di bawah field form
 *   halaman ini               merangkai semuanya dengan komponen Nuxt UI
 */
import { reactive, ref, useTemplateRef } from 'vue'
import { z } from 'zod'
import * as shiftsApi from '../../api/shifts'
import { ALL, useCrudList } from '../../composables/useCrudList'
import { useAuthStore } from '../../stores/auth'
import { isOvernight, shiftDurationMinutes } from '../../utils/date'
import { formatMinutes } from '../../utils/format'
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
  shiftsApi.list,
  { filters: { active: ALL } }
)

// Nilai dikirim apa adanya sebagai parameter `active` ke BE
const statusOptions = [
  { label: 'Semua status', value: ALL },
  { label: 'Aktif', value: 'true' },
  { label: 'Nonaktif', value: 'false' }
]

const columns = [
  { accessorKey: 'name', header: 'Nama' },
  { id: 'time', header: 'Jam kerja (WIB)' },
  { id: 'duration', header: 'Durasi' },
  { accessorKey: 'breakMinutes', header: 'Istirahat' },
  { accessorKey: 'isActive', header: 'Status' },
  { id: 'actions', header: '' }
]

// ---------------------------------------------------------------------------
// 2. Nonaktifkan / aktifkan dari baris tabel
// ---------------------------------------------------------------------------

// id baris yang sedang disimpan, untuk menampilkan loading pada switch-nya saja
const togglingId = ref(null)

async function toggleActive(shift, isActive) {
  togglingId.value = shift.id
  try {
    const updated = await shiftsApi.setActive(shift.id, isActive)
    // Ganti satu baris tanpa mengubah array lama (tanpa mutasi)
    rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
    toast.add({
      title: isActive ? `Shift ${shift.name} diaktifkan` : `Shift ${shift.name} dinonaktifkan`,
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch (err) {
    // Contoh: mengaktifkan shift yang jamnya bentrok dengan shift aktif lain (409 SHIFT_OVERLAP)
    toastError(err, `Shift ${shift.name} gagal diubah`)
  } finally {
    togglingId.value = null
  }
}

// ---------------------------------------------------------------------------
// 3. Form tambah dan ubah (satu modal untuk keduanya)
// ---------------------------------------------------------------------------

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

// Validasi di klien. Server tetap memvalidasi ulang; nama ganda dan jam
// bertumpang tindih hanya bisa diperiksa server karena butuh data lain.
const schema = z.object({
  name: z.string().trim().min(1, 'Nama shift wajib diisi'),
  startTime: z.string().regex(TIME_PATTERN, 'Format jam harus HH:mm'),
  endTime: z.string().regex(TIME_PATTERN, 'Format jam harus HH:mm'),
  breakMinutes: z.number({ error: 'Istirahat wajib diisi' }).int('Harus bilangan bulat').min(0, 'Istirahat minimal 0 menit')
}).superRefine((shift, ctx) => {
  // Aturan yang melibatkan lebih dari satu field
  if (!TIME_PATTERN.test(shift.startTime) || !TIME_PATTERN.test(shift.endTime)) return

  if (shift.startTime === shift.endTime) {
    ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Jam selesai tidak boleh sama dengan jam mulai' })
  } else if (shift.breakMinutes >= shiftDurationMinutes(shift.startTime, shift.endTime)) {
    ctx.addIssue({ code: 'custom', path: ['breakMinutes'], message: 'Istirahat harus lebih singkat dari durasi shift' })
  }
})

// BE tidak menyebut field pada error 409, jadi halaman yang memetakan kode → field
const CONFLICT_FIELDS = {
  SHIFT_NAME_TAKEN: 'name',
  SHIFT_OVERLAP: 'startTime'
}

function emptyShift() {
  return { name: '', startTime: '06:00', endTime: '14:00', breakMinutes: 60 }
}

const form = useTemplateRef('form')
const modalOpen = ref(false)
const editingId = ref(null) // null = tambah, berisi id = ubah
const state = reactive(emptyShift())
const saving = ref(false)

function openCreate() {
  editingId.value = null
  Object.assign(state, emptyShift())
  modalOpen.value = true
}

function openEdit(shift) {
  editingId.value = shift.id
  // Hanya field form yang disalin, sehingga mengubah form tidak ikut
  // mengubah baris di tabel sebelum disimpan
  Object.assign(state, {
    name: shift.name,
    startTime: shift.startTime,
    endTime: shift.endTime,
    breakMinutes: shift.breakMinutes
  })
  modalOpen.value = true
}

// Dipanggil UForm hanya bila schema lolos; event.data berisi hasil validasi
async function onSubmit(event) {
  saving.value = true

  try {
    if (editingId.value === null) {
      await shiftsApi.create(event.data)
      toast.add({ title: 'Shift ditambahkan', color: 'success', icon: 'i-lucide-check' })
    } else {
      await shiftsApi.update(editingId.value, event.data)
      toast.add({ title: 'Shift diperbarui', color: 'success', icon: 'i-lucide-check' })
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
  <UDashboardPanel id="shifts">
    <template #header>
      <UDashboardNavbar title="Shift">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            v-if="auth.can('masterdata:write')"
            icon="i-lucide-plus"
            label="Tambah shift"
            @click="openCreate"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Cari nama shift…"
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
        title="Daftar shift gagal dimuat"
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
        <template #time-cell="{ row }">
          <span class="tabular-nums">{{ row.original.startTime }}–{{ row.original.endTime }}</span>
        </template>

        <template #duration-cell="{ row }">
          <div class="flex flex-wrap items-center gap-2">
            <span>{{ formatMinutes(shiftDurationMinutes(row.original.startTime, row.original.endTime)) }}</span>
            <UBadge
              v-if="isOvernight(row.original.startTime, row.original.endTime)"
              label="Lintas tengah malam"
              icon="i-lucide-moon"
              color="info"
              variant="subtle"
            />
          </div>
        </template>

        <template #breakMinutes-cell="{ row }">
          {{ formatMinutes(row.original.breakMinutes) }}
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
            :aria-label="`Ubah shift ${row.original.name}`"
            @click="openEdit(row.original)"
          />
        </template>

        <!-- Keadaan kosong: bedakan antara belum ada data dan hasil pencarian kosong -->
        <template #empty>
          <UEmpty
            icon="i-lucide-clock"
            :title="search || filters.active !== ALL ? 'Tidak ada shift yang cocok' : 'Belum ada shift'"
            :description="search || filters.active !== ALL ? 'Ubah kata kunci atau filter status.' : 'Shift yang ditambahkan akan tampil di sini.'"
            variant="naked"
          />
        </template>
      </UTable>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} shift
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
    :title="editingId === null ? 'Tambah shift' : 'Ubah shift'"
    description="Jam ditulis dalam WIB. Shift lintas tengah malam boleh, misalnya 22:00–06:00."
  >
    <template #body>
      <UForm
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField label="Nama" name="name" required>
          <UInput v-model="state.name" placeholder="Contoh: Pagi" class="w-full" />
        </UFormField>

        <div class="grid grid-cols-2 gap-4">
          <UFormField label="Jam mulai" name="startTime" required>
            <UInput v-model="state.startTime" type="time" class="w-full" />
          </UFormField>
          <UFormField label="Jam selesai" name="endTime" required>
            <UInput v-model="state.endTime" type="time" class="w-full" />
          </UFormField>
        </div>

        <UFormField label="Istirahat (menit)" name="breakMinutes" required>
          <UInputNumber
            v-model="state.breakMinutes"
            :min="0"
            :step="5"
            class="w-40"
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
