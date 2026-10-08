<script setup>
// Pilih mesin untuk layar Andon. Akun Display mendarat di sini setelah login.
import { onMounted, ref } from 'vue'
import { listOptions } from '../../api/lookups'

definePage({ meta: { permission: 'andon:read' } })

const machines = ref([])
const loading = ref(false)
const error = ref(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    machines.value = await listOptions('/machines', row => row.code)
  } catch (err) {
    error.value = err
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <UDashboardPanel id="andon">
    <template #header>
      <UDashboardNavbar title="Andon">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <p class="text-muted">
        Pilih mesin yang akan ditampilkan di layar ini. Layar Andon terbuka dalam mode layar penuh.
      </p>

      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Daftar mesin gagal dimuat"
        :description="error.message"
        :actions="[{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', onClick: load }]"
      />

      <div v-else-if="loading" class="flex items-center gap-2 text-muted">
        <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" />
        Memuat daftar mesin…
      </div>

      <UEmpty
        v-else-if="machines.length === 0"
        icon="i-lucide-monitor-off"
        title="Belum ada mesin aktif"
      />

      <UPageGrid v-else class="sm:grid-cols-2 lg:grid-cols-3">
        <UPageCard
          v-for="machine in machines"
          :key="machine.value"
          :title="machine.row.code"
          :description="`${machine.row.name} · ${machine.row.line}`"
          :to="`/andon/${machine.row.code}`"
          icon="i-lucide-monitor"
          variant="subtle"
        />
      </UPageGrid>
    </template>
  </UDashboardPanel>
</template>
