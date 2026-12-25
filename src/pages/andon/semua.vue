<script setup>
// Papan seluruh mesin untuk TV di lini: tanpa sidebar, huruf besar, dan
// layar dijaga tetap menyala.
import { usePlantOverviewStore } from '../../stores/plantOverview'
import { useScreenAwake } from '../../composables/useScreenAwake'
import OverviewBoard from '../../components/andon/OverviewBoard.vue'
import ConnectionBadge from '../../components/ConnectionBadge.vue'

definePage({ meta: { title: 'Andon semua mesin', permission: 'andon:read', layout: 'kiosk', back: '/andon' } })

const store = usePlantOverviewStore()
useScreenAwake()
</script>

<template>
  <Teleport defer to="#kiosk-title">
    Semua mesin
  </Teleport>
  <Teleport defer to="#kiosk-status">
    <ConnectionBadge :connected="store.connected" size="xl" />
  </Teleport>

  <OverviewBoard size="xl" />
</template>
