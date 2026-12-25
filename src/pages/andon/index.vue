<script setup>
// Papan seluruh mesin. Akun Display mendarat di sini setelah login; satu mesin
// dibuka dengan menekan kartunya, seluruh mesin di TV lewat "Layar penuh".
import PageNavbar from '../../components/PageNavbar.vue'
import OverviewBoard from '../../components/andon/OverviewBoard.vue'

definePage({ meta: { title: 'Andon', permission: 'andon:read' } })
</script>

<template>
  <UDashboardPanel id="andon">
    <template #header>
      <PageNavbar title="Andon">
        <UButton
          to="/andon/semua"
          label="Layar penuh"
          aria-label="Layar penuh"
          icon="i-lucide-monitor"
          color="neutral"
          variant="outline"
          :ui="{ label: 'hidden sm:inline' }"
        />
      </PageNavbar>
    </template>

    <template #body>
      <OverviewBoard />
    </template>
  </UDashboardPanel>
</template>
