<script setup>
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { listOptions } from '../../../api/lookups'
import { createMasterdataApi } from '../../../api/masterdata'
import ActiveBadge from '../../../components/ActiveBadge.vue'
import LoadError from '../../../components/LoadError.vue'
import MasterdataForm from '../../../components/MasterdataForm.vue'
import PageNavbar from '../../../components/PageNavbar.vue'
import { MASTERDATA_CONFIG } from '../../../config/masterdata'
import { useAuthStore } from '../../../stores/auth'
import { useSelectedMachineStore } from '../../../stores/selectedMachine'
import { formatNumber } from '../../../utils/format'

definePage({ meta: { title: 'Detail mesin', permission: 'masterdata:read' } })

const route = useRoute()
const auth = useAuthStore()
const selection = useSelectedMachineStore()
const config = MASTERDATA_CONFIG.machines
const isDev = import.meta.env.DEV // halaman latihan tidak ikut ke hasil build
const api = createMasterdataApi(config.resource, config.fields.map(field => field.key))
const editor = useTemplateRef('editor')
const machine = ref(null)
const itemOptions = ref([])
const error = ref(null)
const loading = ref(true)
const allowedItems = computed(() => itemOptions.value.filter(option => machine.value?.itemIds?.includes(option.value)))

function applyMachine(value) {
  machine.value = value
  selection.machine = { id: value.id, code: value.code, name: value.name }
}

watch(() => route.params.id, async (id, _, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  machine.value = null
  loading.value = true
  error.value = null
  try {
    const [result, options] = await Promise.all([
      api.get(id),
      listOptions('/items', row => `${row.partNumber} · ${row.partName}`, { activeOnly: false })
    ])
    if (!active) return
    itemOptions.value = options
    applyMachine(result)
  } catch (err) {
    if (active) error.value = err
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <UDashboardPanel id="masterdata-machine-detail">
    <template #header>
      <PageNavbar :title="machine ? `${machine.code} · ${machine.name}` : 'Detail mesin'" back="/masterdata/machines" back-label="Kembali ke daftar mesin">
        <template v-if="machine" #trailing>
          <ActiveBadge :active="machine.isActive" />
        </template>
        <UButton
          v-if="machine && auth.can('andon:read')"
          :to="`/andon/${machine.code}`"
          label="Buka Andon"
          aria-label="Buka Andon"
          icon="i-lucide-monitor"
          color="neutral"
          variant="outline"
          :ui="{ label: 'hidden sm:inline' }"
        />
        <UButton
          v-if="machine && auth.can('masterdata:write')"
          label="Ubah"
          icon="i-lucide-pencil"
          @click="editor?.openEdit(machine)"
        />
      </PageNavbar>
    </template>

    <template #body>
      <LoadError
        v-if="error"
        title="Detail mesin gagal dimuat"
        :error="error"
        :retry="false"
      />
      <USkeleton v-else-if="loading" class="h-36 w-full" />
      <template v-else-if="machine">
        <UCard title="Rincian">
          <dl class="grid gap-x-6 gap-y-5 sm:grid-cols-3">
            <div v-for="field in [['Kode mesin', machine.code], ['Nama mesin', machine.name], ['Lini produksi', machine.line]]" :key="field[0]">
              <dt class="text-sm text-muted">
                {{ field[0] }}
              </dt>
              <dd class="font-medium text-highlighted">
                {{ field[1] }}
              </dd>
            </div>
          </dl>
        </UCard>
        <UCard title="Item yang dapat diproduksi" :ui="{ body: 'p-0 sm:p-0' }">
          <ul v-if="allowedItems.length" class="divide-y divide-default">
            <li v-for="option in allowedItems" :key="option.value" class="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6">
              <span><span class="font-medium text-highlighted">{{ option.row.partNumber }}</span> · {{ option.row.partName }}</span>
              <span class="shrink-0 text-muted tabular-nums">CT {{ formatNumber(option.row.plannedCtSec, { digits: 1 }) }} detik</span>
            </li>
          </ul>
          <UEmpty
            v-else
            icon="i-lucide-package"
            title="Belum ada item"
            description="Tetapkan item lewat tombol Ubah agar mesin ini bisa dipakai work order."
            variant="naked"
            size="sm"
          />
        </UCard>
        <UButton
          v-if="isDev"
          to="/latihan/counter"
          label="Buka latihan penghitung"
          color="neutral"
          variant="outline"
          class="self-start"
        />
      </template>
    </template>
  </UDashboardPanel>

  <MasterdataForm
    ref="editor"
    :config="config"
    :lookup-options="{ itemIds: itemOptions }"
    @saved="applyMachine"
  />
</template>
