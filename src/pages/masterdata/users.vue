<script setup>
/*
 * Masterdata pengguna, disalin dari pola CRUD acuan pages/masterdata/shifts.vue.
 *
 * Pembagian tugas:
 *   api/users.js              pemanggilan API dan penyesuaian bentuk data
 *   composables/useCrudList   daftar, paginasi, pencarian, dan filter + query URL
 *   utils/formErrors.js       error API → pesan di bawah field form
 *   halaman ini               merangkai semuanya dengan komponen Nuxt UI
 *
 * Bedanya dengan pola acuan: ada pilihan peran dan mesin (dimuat sekali saat
 * halaman dibuka), dan kata sandi hanya wajib saat menambah pengguna.
 */
import { computed, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { z } from 'zod'
import * as machinesApi from '../../api/machines'
import * as rolesApi from '../../api/roles'
import * as usersApi from '../../api/users'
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
// 1. Pilihan peran dan mesin
// ---------------------------------------------------------------------------

// Peran tidak punya isActive, jadi tidak memakai listOptions (yang memfilter
// active=true). Mesin dimuat semuanya, termasuk yang nonaktif, supaya kode
// mesin lama milik pengguna tetap bisa ditampilkan.
const roles = ref([])
const machines = ref([])

onMounted(async () => {
  try {
    const [roleResult, machineResult] = await Promise.all([
      rolesApi.list({ limit: 100 }),
      machinesApi.list({ limit: 100 })
    ])
    roles.value = roleResult.rows
    machines.value = machineResult.rows
  } catch (err) {
    toastError(err, 'Pilihan peran dan mesin gagal dimuat')
  }
})

const roleName = id => roles.value.find(role => role.id === id)?.name ?? '-'
const machineCode = id => machines.value.find(machine => machine.id === id)?.code ?? `#${id}`

const roleOptions = computed(() => roles.value.map(role => ({ label: role.name, value: role.id })))

// Nilai filter selalu string karena ikut ditulis ke URL
const roleFilterOptions = computed(() => [
  { label: 'Semua peran', value: ALL },
  ...roles.value.map(role => ({ label: role.name, value: String(role.id) }))
])

// ---------------------------------------------------------------------------
// 2. Daftar
// ---------------------------------------------------------------------------

const { rows, meta, loading, error, reload, page, search, filters } = useCrudList(
  usersApi.list,
  { filters: { active: ALL, roleId: ALL } }
)

// Nilai dikirim apa adanya sebagai parameter `active` ke BE
const statusOptions = [
  { label: 'Semua status', value: ALL },
  { label: 'Aktif', value: 'true' },
  { label: 'Nonaktif', value: 'false' }
]

const isFiltered = computed(() => search.value || filters.active !== ALL || filters.roleId !== ALL)

const columns = [
  { accessorKey: 'name', header: 'Nama' },
  { accessorKey: 'email', header: 'Email' },
  { accessorKey: 'roleId', header: 'Peran' },
  { accessorKey: 'machineIds', header: 'Mesin' },
  { accessorKey: 'isActive', header: 'Status' },
  { id: 'actions', header: '' }
]

// ---------------------------------------------------------------------------
// 3. Nonaktifkan / aktifkan dari baris tabel
// ---------------------------------------------------------------------------

// id baris yang sedang disimpan, untuk menampilkan loading pada switch-nya saja
const togglingId = ref(null)

async function toggleActive(user, isActive) {
  togglingId.value = user.id
  try {
    const updated = await usersApi.setActive(user.id, isActive)
    // Ganti satu baris tanpa mengubah array lama (tanpa mutasi)
    rows.value = rows.value.map(row => (row.id === updated.id ? updated : row))
    toast.add({
      title: isActive ? `${user.name} diaktifkan` : `${user.name} dinonaktifkan`,
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch (err) {
    toastError(err, `${user.name} gagal diubah`)
  } finally {
    togglingId.value = null
  }
}

// ---------------------------------------------------------------------------
// 4. Form tambah dan ubah (satu modal untuk keduanya)
// ---------------------------------------------------------------------------

const form = useTemplateRef('form')
const modalOpen = ref(false)
const editingId = ref(null) // null = tambah, berisi id = ubah
const saving = ref(false)

// Validasi di klien. Server tetap memvalidasi ulang; email ganda hanya bisa
// diperiksa server karena butuh data pengguna lain.
// Kata sandi wajib saat menambah; saat mengubah, kosong = tidak diganti.
const schema = computed(() => z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi'),
  email: z.email('Format email tidak valid'),
  password: editingId.value === null
    ? z.string().min(8, 'Kata sandi minimal 8 karakter')
    : z.union([z.literal(''), z.string().min(8, 'Kata sandi minimal 8 karakter')]),
  roleId: z.number({ error: 'Peran wajib dipilih' }).int(),
  machineIds: z.array(z.number().int()),
  isActive: z.boolean()
}))

// BE tidak menyebut field pada error 409, jadi halaman yang memetakan kode → field.
// Nama kode masih asumsi; cocokkan dengan OpenAPI BE.
const CONFLICT_FIELDS = {
  USER_EMAIL_TAKEN: 'email'
}

// Pengguna baru langsung aktif; nonaktifkan lewat switch di tabel bila perlu
function emptyUser() {
  return { name: '', email: '', password: '', roleId: undefined, machineIds: [], isActive: true }
}

const state = reactive(emptyUser())

// Mesin aktif, ditambah mesin nonaktif yang masih dipegang pengguna yang
// sedang diubah, supaya pilihan lamanya tidak hilang diam-diam
const machineOptions = computed(() => machines.value
  .filter(machine => machine.isActive || state.machineIds.includes(machine.id))
  .map(machine => ({
    label: machine.isActive ? `${machine.code} · ${machine.name}` : `${machine.code} · ${machine.name} (nonaktif)`,
    value: machine.id
  })))

function openCreate() {
  editingId.value = null
  Object.assign(state, emptyUser())
  modalOpen.value = true
}

function openEdit(user) {
  editingId.value = user.id
  // Hanya field form yang disalin, sehingga mengubah form tidak ikut
  // mengubah baris di tabel sebelum disimpan. Kata sandi tidak pernah
  // dikirim server, jadi selalu dimulai kosong.
  Object.assign(state, {
    name: user.name,
    email: user.email,
    password: '',
    roleId: user.roleId,
    machineIds: [...(user.machineIds ?? [])],
    isActive: user.isActive
  })
  modalOpen.value = true
}

// Dipanggil UForm hanya bila schema lolos; event.data berisi hasil validasi
async function onSubmit(event) {
  saving.value = true

  try {
    if (editingId.value === null) {
      await usersApi.create(event.data)
      toast.add({ title: 'Pengguna ditambahkan', color: 'success', icon: 'i-lucide-check' })
    } else {
      await usersApi.update(editingId.value, event.data)
      toast.add({ title: 'Pengguna diperbarui', color: 'success', icon: 'i-lucide-check' })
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
  <UDashboardPanel id="users">
    <template #header>
      <UDashboardNavbar title="Pengguna">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            v-if="auth.can('masterdata:write')"
            icon="i-lucide-plus"
            label="Tambah pengguna"
            @click="openCreate"
          />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Cari nama atau email…"
            class="w-full sm:w-64"
          />
          <USelect
            v-model="filters.roleId"
            :items="roleFilterOptions"
            class="w-40"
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
        title="Daftar pengguna gagal dimuat"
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
        <template #name-cell="{ row }">
          <span class="font-medium">{{ row.original.name }}</span>
        </template>

        <template #roleId-cell="{ row }">
          {{ roleName(row.original.roleId) }}
        </template>

        <template #machineIds-cell="{ row }">
          <div v-if="row.original.machineIds?.length" class="flex flex-wrap gap-1">
            <UBadge
              v-for="id in row.original.machineIds"
              :key="id"
              :label="machineCode(id)"
              color="neutral"
              variant="outline"
            />
          </div>
          <span v-else class="text-muted">-</span>
        </template>

        <template #isActive-cell="{ row }">
          <!-- Status selalu ditulis dengan teks, tidak hanya warna switch.
               Admin tidak bisa menonaktifkan akunnya sendiri dari sini. -->
          <USwitch
            v-if="auth.can('masterdata:write')"
            :model-value="row.original.isActive"
            :label="row.original.isActive ? 'Aktif' : 'Nonaktif'"
            :loading="togglingId === row.original.id"
            :disabled="togglingId === row.original.id || row.original.id === auth.user?.id"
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
            :aria-label="`Ubah pengguna ${row.original.name}`"
            @click="openEdit(row.original)"
          />
        </template>

        <!-- Keadaan kosong: bedakan antara belum ada data dan hasil pencarian kosong -->
        <template #empty>
          <UEmpty
            icon="i-lucide-users"
            :title="isFiltered ? 'Tidak ada pengguna yang cocok' : 'Belum ada pengguna'"
            :description="isFiltered ? 'Ubah kata kunci atau filter.' : 'Pengguna yang ditambahkan akan tampil di sini.'"
            variant="naked"
          />
        </template>
      </UTable>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} pengguna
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
    :title="editingId === null ? 'Tambah pengguna' : 'Ubah pengguna'"
    description="Izin pengguna mengikuti perannya."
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
          <UInput v-model="state.name" placeholder="Contoh: Budi Operator" class="w-full" />
        </UFormField>

        <UFormField label="Email" name="email" required>
          <UInput
            v-model="state.email"
            type="email"
            autocomplete="off"
            placeholder="Contoh: budi@contoh.id"
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="Kata sandi"
          name="password"
          :required="editingId === null"
          :help="editingId === null ? 'Minimal 8 karakter.' : 'Kosongkan bila tidak ingin mengganti kata sandi.'"
        >
          <UInput
            v-model="state.password"
            type="password"
            autocomplete="new-password"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Peran" name="roleId" required>
          <USelect
            v-model="state.roleId"
            :items="roleOptions"
            placeholder="Pilih peran"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Mesin" name="machineIds" help="Mesin yang boleh dijalankan operator ini di Playground.">
          <USelectMenu
            v-model="state.machineIds"
            :items="machineOptions"
            value-key="value"
            multiple
            placeholder="Pilih mesin"
            class="w-full"
          />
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
