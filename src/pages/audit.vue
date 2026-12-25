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
import DatePicker from '../components/DatePicker.vue'
import ListFooter from '../components/ListFooter.vue'
import LoadError from '../components/LoadError.vue'
import PageNavbar from '../components/PageNavbar.vue'

definePage({ meta: { title: 'Riwayat perubahan', permission: 'audit:read' } })

const { rows, meta, loading, error, reload, page, limit, filters } = useCrudList(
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

// Baris UTimeline; isi perubahannya digambar slot description
const items = computed(() => rows.value.map(entry => ({
  value: entry.id,
  entry,
  icon: entry.action === 'CREATE' ? 'i-lucide-plus' : 'i-lucide-pencil',
  date: `${formatWib(entry.createdAt)} WIB`
})))
</script>

<template>
  <UDashboardPanel id="audit">
    <template #header>
      <PageNavbar title="Riwayat perubahan">
        <UTooltip text="Muat ulang">
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="ghost"
            aria-label="Muat ulang"
            :loading="loading"
            @click="reload"
          />
        </UTooltip>
      </PageNavbar>
    </template>

    <template #body>
      <div class="flex flex-wrap items-center gap-2">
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
        <DatePicker
          v-model="filters.from"
          prefix="Dari"
          clearable
          aria-label="Dari tanggal"
          class="min-w-48 flex-1 sm:w-52 sm:flex-none"
        />
        <DatePicker
          v-model="filters.to"
          prefix="Sampai"
          clearable
          aria-label="Sampai tanggal"
          class="min-w-48 flex-1 sm:w-52 sm:flex-none"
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

      <LoadError
        v-if="error"
        title="Riwayat gagal dimuat"
        :error="error"
        @retry="reload"
      />
      <div v-else-if="loading && !rows.length" class="flex flex-col gap-6" aria-busy="true">
        <div v-for="n in 5" :key="n" class="flex gap-3">
          <USkeleton class="size-8 rounded-full" />
          <div class="grid flex-1 gap-2">
            <USkeleton class="h-4 w-32" />
            <USkeleton class="h-4 w-64" />
          </div>
        </div>
      </div>
      <UEmpty
        v-else-if="!rows.length"
        icon="i-lucide-history"
        :title="isFiltered ? 'Tidak ada perubahan yang cocok' : 'Belum ada perubahan tercatat'"
        :description="isFiltered ? 'Ubah atau atur ulang filter.' : 'Perubahan masterdata dan pengguna akan muncul di sini.'"
        variant="naked"
      />

      <UTimeline
        v-else
        :items="items"
        color="neutral"
        class="max-w-4xl"
      >
        <template #title="{ item: { entry } }">
          <span class="font-semibold">{{ entry.user?.name ?? 'Sistem' }}</span>
          <span class="font-normal text-muted">{{ entry.action === 'CREATE' ? ' menambahkan ' : ' mengubah ' }}</span>
          {{ (AUDIT_ENTITIES[entry.entity] ?? entry.entity).toLowerCase() }} {{ entry.entityLabel }}
        </template>
        <template #description="{ item: { entry } }">
          <dl class="mt-2 grid gap-x-6 gap-y-1.5 rounded-lg bg-elevated/50 px-3 py-2 md:grid-cols-2">
            <div v-for="change in entry.changes" :key="change.field" class="flex flex-wrap gap-x-2">
              <dt class="text-muted">
                {{ auditFieldLabel(entry.entity, change.field) }}
              </dt>
              <dd class="min-w-0 wrap-break-word text-highlighted">
                <template v-if="change.field === 'password'">
                  diganti
                </template>
                <template v-else>
                  <template v-if="entry.action !== 'CREATE'">
                    <span class="text-muted line-through">{{ auditValue(entry.entity, change.field, change.from, names) }}</span>
                    <UIcon name="i-lucide-arrow-right" class="mx-1.5 inline size-3.5 align-middle text-dimmed" aria-label="menjadi" />
                  </template>
                  {{ auditValue(entry.entity, change.field, change.to, names) }}
                </template>
              </dd>
            </div>
          </dl>
        </template>
      </UTimeline>

      <ListFooter
        v-if="!error"
        v-model:page="page"
        v-model:limit="limit"
        :total="meta.total"
        noun="perubahan"
      />
    </template>
  </UDashboardPanel>
</template>
