<script setup>
// Papan seluruh mesin. Akun Display mendarat di sini setelah login; satu mesin
// dibuka dengan menekan kartunya, seluruh mesin di TV lewat "Layar penuh".
import OverviewBoard from '../../components/andon/OverviewBoard.vue'

definePage({ meta: { title: 'Andon', permission: 'andon:read' } })
</script>

<template>
  <UDashboardPanel id="andon">
    <template #header>
      <UDashboardNavbar title="Andon">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton
            to="/andon/semua"
            label="Layar penuh"
            icon="i-lucide-monitor"
            color="neutral"
            variant="outline"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <OverviewBoard />
    </template>
  </UDashboardPanel>
</template>
