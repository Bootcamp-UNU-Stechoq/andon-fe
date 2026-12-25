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
import { computed, reactive, ref, useTemplateRef } from 'vue'
import { z } from 'zod'
import * as shiftsApi from '../../api/shifts'
import { useConfirm } from '../../composables/useConfirm'
import { ALL, useCrudList } from '../../composables/useCrudList'
import { useAuthStore } from '../../stores/auth'
import { isOvernight, shiftDurationMinutes } from '../../utils/date'
import { formatMinutes } from '../../utils/format'
import { setFormErrors } from '../../utils/formErrors'
import ActiveBadge from '../../components/ActiveBadge.vue'
import ListFooter from '../../components/ListFooter.vue'
import LoadError from '../../components/LoadError.vue'
import PageNavbar from '../../components/PageNavbar.vue'
import TimePicker from '../../components/TimePicker.vue'

// Semua yang punya izin baca boleh membuka (diperiksa router/guards.js).
// Tombol tulis diperiksa terpisah dengan auth.can('masterdata:write').
definePage({ meta: { title: 'Shift', permission: 'masterdata:read' } })

const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()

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

const { rows, meta, loading, error, reload, page, limit, search, filters } = useCrudList(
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
  { id: 'actions', header: '', meta: { class: { td: 'text-end' } } }
]

const isFiltered = computed(() => Boolean(search.value) || filters.active !== ALL)

function resetFilters() {
  search.value = ''
  filters.active = ALL
}

// ---------------------------------------------------------------------------
// 2. Menu baris: ubah, nonaktifkan, aktifkan
// ---------------------------------------------------------------------------

// true bila berhasil; false membuat modal konfirmasi tetap terbuka
async function setActive(shift, isActive) {
  try {
    const updated = await shiftsApi.setActive(shift.id, isActive)
    // Ganti satu baris tanpa mengubah array lama (tanpa mutasi)
    rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
    toast.add({
      title: isActive ? `Shift ${shift.name} diaktifkan` : `Shift ${shift.name} dinonaktifkan`,
      color: 'success',
      icon: 'i-lucide-check'
    })
    return true
  } catch (err) {
    // Contoh: mengaktifkan shift yang jamnya bentrok dengan shift aktif lain (409 SHIFT_OVERLAP)
    toastError(err, `Shift ${shift.name} gagal diubah`)
    return false
  }
}

function rowMenu(shift) {
  return [
    [{ label: 'Ubah', icon: 'i-lucide-pencil', onSelect: () => openEdit(shift) }],
    [shift.isActive
      ? {
          label: 'Nonaktifkan',
          icon: 'i-lucide-circle-minus',
          color: 'error',
          onSelect: () => confirm({
            title: `Nonaktifkan shift ${shift.name}?`,
            description: 'Work order lama tetap tersimpan, tetapi shift ini tidak bisa dipilih lagi untuk work order baru.',
            confirmLabel: 'Nonaktifkan',
            action: () => setActive(shift, false)
          })
        }
      : { label: 'Aktifkan', icon: 'i-lucide-circle-check', onSelect: () => setActive(shift, true) }]
  ]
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
      <PageNavbar title="Shift">
        <UButton
          v-if="auth.can('masterdata:write')"
          icon="i-lucide-plus"
          label="Tambah shift"
          aria-label="Tambah shift"
          :ui="{ label: 'hidden sm:inline' }"
          @click="openCreate"
        />
      </PageNavbar>
    </template>

    <template #body>
      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari nama shift…"
          aria-label="Cari shift"
          class="w-full sm:w-72"
        />
        <USelect
          v-model="filters.active"
          :items="statusOptions"
          aria-label="Filter status"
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

      <!-- Keadaan gagal: pesan yang bisa dipahami + tombol coba lagi -->
      <LoadError
        v-if="error"
        title="Daftar shift gagal dimuat"
        :error="error"
        @retry="reload"
      />

      <!-- Keadaan memuat ditangani UTable lewat prop loading -->
      <UTable
        v-else
        :data="rows"
        :columns="columns"
        :loading="loading"
        class="hidden shrink-0 md:block"
      >
        <template #name-cell="{ row }">
          <span class="font-medium text-highlighted">{{ row.original.name }}</span>
        </template>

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
          <ActiveBadge :active="row.original.isActive" />
        </template>

        <template #actions-cell="{ row }">
          <UDropdownMenu v-if="auth.can('masterdata:write')" :items="rowMenu(row.original)" :content="{ align: 'end' }">
            <UButton
              icon="i-lucide-ellipsis-vertical"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="`Menu shift ${row.original.name}`"
            />
          </UDropdownMenu>
        </template>

        <!-- Keadaan kosong: bedakan antara belum ada data dan hasil pencarian kosong -->
        <template #empty>
          <UEmpty
            icon="i-lucide-clock"
            :title="isFiltered ? 'Tidak ada shift yang cocok' : 'Belum ada shift'"
            :description="isFiltered ? 'Ubah kata kunci atau filter status.' : 'Shift yang ditambahkan akan tampil di sini.'"
            variant="naked"
          />
        </template>
      </UTable>

      <!-- Ponsel: satu shift satu kartu -->
      <div v-if="!error" class="flex flex-col gap-3 md:hidden">
        <template v-if="loading && !rows.length">
          <USkeleton v-for="n in 3" :key="n" class="h-24" />
        </template>
        <UEmpty
          v-else-if="!rows.length"
          icon="i-lucide-clock"
          title="Tidak ada shift"
          variant="naked"
        />
        <UCard v-for="shift in rows" :key="shift.id" :ui="{ body: 'flex items-start justify-between gap-2 p-4' }">
          <div class="flex flex-col items-start gap-2">
            <div>
              <p class="font-medium text-highlighted">
                {{ shift.name }}
              </p>
              <p class="text-sm text-muted tabular-nums">
                {{ shift.startTime }}–{{ shift.endTime }} WIB · {{ formatMinutes(shiftDurationMinutes(shift.startTime, shift.endTime)) }} · istirahat {{ formatMinutes(shift.breakMinutes) }}
              </p>
            </div>
            <ActiveBadge :active="shift.isActive" />
          </div>
          <UDropdownMenu v-if="auth.can('masterdata:write')" :items="rowMenu(shift)" :content="{ align: 'end' }">
            <UButton
              icon="i-lucide-ellipsis-vertical"
              color="neutral"
              variant="ghost"
              class="-me-2 -mt-1"
              :aria-label="`Menu shift ${shift.name}`"
            />
          </UDropdownMenu>
        </UCard>
      </div>

      <ListFooter
        v-if="!error"
        v-model:page="page"
        v-model:limit="limit"
        :total="meta.total"
        noun="shift"
      />
    </template>
  </UDashboardPanel>

  <UModal
    v-model:open="modalOpen"
    :title="editingId === null ? 'Tambah shift' : 'Ubah shift'"
    description="Jam ditulis dalam WIB. Shift lintas tengah malam boleh, misalnya 22:00–06:00."
    :ui="{ footer: 'justify-end' }"
  >
    <template #body>
      <!-- Tombol Simpan ada di kaki modal; atribut form="shift-form" menghubungkannya -->
      <UForm
        id="shift-form"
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
            <TimePicker v-model="state.startTime" class="w-full" />
          </UFormField>
          <UFormField label="Jam selesai" name="endTime" required>
            <TimePicker v-model="state.endTime" class="w-full" />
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
      </UForm>
    </template>
    <template #footer>
      <UButton
        label="Batal"
        color="neutral"
        variant="outline"
        @click="modalOpen = false"
      />
      <UButton
        type="submit"
        form="shift-form"
        label="Simpan"
        :loading="saving"
      />
    </template>
  </UModal>
</template>
