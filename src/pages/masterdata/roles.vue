<script setup>
/*
 * Masterdata peran, HANYA BACA.
 *
 * Izin tiap peran ditentukan BE (seeder) dan FE memetakannya lewat nama peran
 * (config/permissions.js). Menambah atau mengganti nama peran dari FE akan
 * membuat pengguna peran itu kehilangan izinnya, jadi halaman ini hanya
 * menampilkan daftar peran beserta izinnya sebagai rujukan saat mengatur
 * pengguna.
 */
import { useCrudList } from '../../composables/useCrudList'
import * as rolesApi from '../../api/roles'
import { permissionsForRole } from '../../config/permissions'

definePage({ meta: { permission: 'masterdata:read' } })

// Peran tidak punya isActive, jadi tidak ada filter status
const { rows, meta, loading, error, reload, page, search } = useCrudList(rolesApi.list)

const columns = [
  { accessorKey: 'name', header: 'Peran' },
  { accessorKey: 'description', header: 'Keterangan' },
  { id: 'permissions', header: 'Izin' }
]
</script>

<template>
  <UDashboardPanel id="roles">
    <template #header>
      <UDashboardNavbar title="Peran">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar>
        <template #left>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Cari peran…"
            class="w-full sm:w-64"
          />
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <UAlert
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        title="Peran dan izinnya diatur oleh BE"
        description="Halaman ini hanya menampilkan peran yang tersedia. Atur peran pengguna di menu Pengguna."
      />

      <!-- Keadaan gagal: pesan yang bisa dipahami + tombol coba lagi -->
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Daftar peran gagal dimuat"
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
        <template #name-cell="{ row }">
          <span class="font-medium">{{ row.original.name }}</span>
        </template>

        <template #permissions-cell="{ row }">
          <div v-if="permissionsForRole(row.original.name).length" class="flex flex-wrap gap-1">
            <UBadge
              v-for="permission in permissionsForRole(row.original.name)"
              :key="permission"
              :label="permission"
              color="neutral"
              variant="outline"
              class="font-mono"
            />
          </div>
          <span v-else class="text-muted">Tidak ada izin</span>
        </template>

        <template #empty>
          <UEmpty
            icon="i-lucide-shield"
            :title="search ? 'Tidak ada peran yang cocok' : 'Belum ada peran'"
            :description="search ? 'Ubah kata kunci pencarian.' : 'Peran dibuat oleh BE lewat seeder.'"
            variant="naked"
          />
        </template>
      </UTable>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} peran
        </p>
        <UPagination
          v-model:page="page"
          :total="meta.total"
          :items-per-page="meta.limit"
        />
      </div>
    </template>
  </UDashboardPanel>
</template>
