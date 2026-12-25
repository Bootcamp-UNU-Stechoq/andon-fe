<script setup>
/*
 * Riwayat perubahan masterdata dan pengguna (audit:read): siapa mengubah apa,
 * kapan, dari nilai apa ke nilai apa. Hanya baca; catatannya dibuat BE di
 * transaksi yang sama dengan perubahannya.
 */
import { computed, onMounted, ref } from 'vue'
import * as auditApi from '../api/audit'
import { listOptions } from '../api/lookups'
import { ALL, useCrudList } from '../composables/useCrudList'
import { AUDIT_ENTITIES, auditFieldLabel, auditValue } from '../config/audit'
import { formatWib } from '../utils/date'
import FilterToolbar from '../components/FilterToolbar.vue'

definePage({ meta: { title: 'Riwayat perubahan', permission: 'audit:read' } })

const { rows, meta, loading, error, reload, page, filters } = useCrudList(
  auditApi.list,
  { filters: { entity: ALL, userId: ALL, from: '', to: '' } }
)

const entityOptions = [
  { label: 'Semua data', value: ALL },
  ...Object.entries(AUDIT_ENTITIES).map(([value, label]) => ({ label, value }))
]

const users = ref([])
const userOptions = computed(() => [
  { label: 'Semua pelaku', value: ALL },
  ...users.value.map(option => ({ label: option.label, value: String(option.value) }))
])

// Id di catatan (peran, mesin, item) diterjemahkan ke namanya
const names = ref({})

onMounted(async () => {
  const toMap = options => new Map(options.map(option => [option.value, option.label]))
  const load = (resource, label) => listOptions(resource, label, { activeOnly: false }).catch(() => [])
  const [userList, roles, machines, items] = await Promise.all([
    load('/users', row => row.name),
    load('/roles', row => row.name),
    load('/machines', row => row.code),
    load('/items', row => row.partNumber)
  ])
  users.value = userList
  names.value = { roleId: toMap(roles), machineIds: toMap(machines), itemIds: toMap(items) }
})

const isFiltered = computed(() => filters.entity !== ALL || filters.userId !== ALL || Boolean(filters.from || filters.to))

function resetFilters() {
  Object.assign(filters, { entity: ALL, userId: ALL, from: '', to: '' })
}
</script>

<template>
  <UDashboardPanel id="audit">
    <template #header>
      <UDashboardNavbar title="Riwayat perubahan">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="ghost"
            aria-label="Muat ulang"
            :loading="loading"
            @click="reload"
          />
        </template>
      </UDashboardNavbar>

      <FilterToolbar>
        <USelect
          v-model="filters.entity"
          :items="entityOptions"
          aria-label="Filter jenis data"
          class="min-w-36 flex-1 sm:w-44 sm:flex-none"
        />
        <USelectMenu
          v-model="filters.userId"
          :items="userOptions"
          value-key="value"
          aria-label="Filter pelaku"
          class="min-w-36 flex-1 sm:w-48 sm:flex-none"
        />
        <UInput
          v-model="filters.from"
          type="date"
          aria-label="Dari tanggal"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />
        <UInput
          v-model="filters.to"
          type="date"
          aria-label="Sampai tanggal"
          class="min-w-36 flex-1 sm:w-40 sm:flex-none"
        />
        <UButton
          v-if="isFiltered"
          label="Atur ulang"
          icon="i-lucide-rotate-ccw"
          color="neutral"
          variant="ghost"
          @click="resetFilters"
        />
      </FilterToolbar>
    </template>

    <template #body>
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Riwayat gagal dimuat"
        :description="error.message"
        :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', onClick: reload }]"
      />
      <div v-else-if="loading && !rows.length" class="flex flex-col gap-3" aria-busy="true">
        <USkeleton v-for="n in 5" :key="n" class="h-20" />
      </div>
      <UEmpty
        v-else-if="!rows.length"
        icon="i-lucide-history"
        :title="isFiltered ? 'Tidak ada perubahan yang cocok' : 'Belum ada perubahan tercatat'"
        :description="isFiltered ? 'Ubah atau atur ulang filter.' : 'Perubahan masterdata dan pengguna akan muncul di sini.'"
        variant="naked"
      />

      <ol v-else class="flex flex-col divide-y divide-default rounded-lg ring ring-default">
        <li v-for="entry in rows" :key="entry.id" class="flex flex-col gap-2 p-4">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <UBadge
              :label="entry.action === 'CREATE' ? 'Ditambahkan' : 'Diubah'"
              :color="entry.action === 'CREATE' ? 'success' : 'info'"
              :icon="entry.action === 'CREATE' ? 'i-lucide-plus' : 'i-lucide-pencil'"
              variant="subtle"
            />
            <span class="font-medium text-highlighted">{{ AUDIT_ENTITIES[entry.entity] ?? entry.entity }} · {{ entry.entityLabel }}</span>
            <span class="text-sm text-muted sm:ms-auto">{{ entry.user?.name ?? 'Sistem' }} · {{ formatWib(entry.createdAt) }} WIB</span>
          </div>
          <dl class="grid gap-x-6 gap-y-1 text-sm md:grid-cols-2">
            <div v-for="change in entry.changes" :key="change.field" class="flex flex-wrap gap-x-2">
              <dt class="text-muted">
                {{ auditFieldLabel(entry.entity, change.field) }}:
              </dt>
              <dd class="min-w-0 wrap-break-word">
                <template v-if="change.field === 'password'">
                  diganti
                </template>
                <template v-else>
                  <template v-if="entry.action !== 'CREATE'">
                    <span class="text-muted line-through">{{ auditValue(entry.entity, change.field, change.from, names) }}</span>
                    <UIcon name="i-lucide-arrow-right" class="mx-1 inline size-3.5 align-middle" aria-label="menjadi" />
                  </template>
                  <span class="font-medium text-highlighted">{{ auditValue(entry.entity, change.field, change.to, names) }}</span>
                </template>
              </dd>
            </div>
          </dl>
        </li>
      </ol>

      <div v-if="!error" class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
        <p class="text-sm text-muted">
          Total {{ meta.total }} perubahan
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
</template>
