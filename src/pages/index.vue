<script setup>
/*
 * Beranda menurut izin, bukan nama peran:
 *   analytics:read + andon:read   ringkasan pabrik (Supervisor, Admin)
 *   production:operate            shift dan WO milik Operator
 *   selain itu                    pintasan ke menu yang boleh dibuka
 */
import { computed } from 'vue'
import { useAuthStore } from '../stores/auth'
import { filterMenu } from '../config/menu'
import { formatWib } from '../utils/date'
import OperatorHome from '../components/home/OperatorHome.vue'
import SupervisorHome from '../components/home/SupervisorHome.vue'

definePage({ meta: { title: 'Beranda' } })

const auth = useAuthStore()

const view = computed(() => {
  if (auth.can('analytics:read') && auth.can('andon:read')) return SupervisorHome
  if (auth.can('production:operate')) return OperatorHome
  return null
})

const shortcuts = computed(() => filterMenu(auth.can)
  .flatMap(item => item.children ?? [item])
  .filter(item => item.to !== '/'))

const today = formatWib(new Date(), 'EEEE, d MMMM yyyy')
</script>

<template>
  <UDashboardPanel id="home">
    <template #header>
      <UDashboardNavbar title="Beranda">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <span class="hidden text-sm text-muted sm:inline">{{ today }}</span>
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <component :is="view" v-if="view" />
      <UPageGrid v-else class="sm:grid-cols-2 lg:grid-cols-3">
        <UPageCard
          v-for="item in shortcuts"
          :key="item.to"
          :title="item.label"
          :to="item.to"
          :icon="item.icon ?? 'i-lucide-arrow-right'"
          variant="subtle"
        />
      </UPageGrid>
    </template>
  </UDashboardPanel>
</template>
