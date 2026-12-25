<script setup>
/*
 * Beranda menurut izin, bukan nama peran:
 *   analytics:read + andon:read   ringkasan pabrik (Supervisor, Admin)
 *   selain itu                    pintasan ke menu yang boleh dibuka
 * Operator dan Display tidak sampai ke sini: guards.js mengarahkannya ke
 * /operator dan /andon (config/home.js).
 */
import { computed } from 'vue'
import { useAuthStore } from '../stores/auth'
import { filterMenu } from '../config/menu'
import { formatWib } from '../utils/date'
import PageNavbar from '../components/PageNavbar.vue'
import SupervisorHome from '../components/home/SupervisorHome.vue'

definePage({ meta: { title: 'Beranda' } })

const auth = useAuthStore()

const isSupervisor = computed(() => auth.can('analytics:read') && auth.can('andon:read'))

const shortcuts = computed(() => filterMenu(auth.can)
  .flatMap(item => item.children ?? [item])
  .filter(item => item.to !== '/'))

const today = formatWib(new Date(), 'EEEE, d MMMM yyyy')
</script>

<template>
  <UDashboardPanel id="home">
    <template #header>
      <PageNavbar title="Beranda">
        <span class="hidden text-sm text-muted sm:inline">{{ today }}</span>
      </PageNavbar>
    </template>

    <template #body>
      <SupervisorHome v-if="isSupervisor" />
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
