<script setup>
// Lencana status work order: warna, ikon, dan teks dari config/workOrder.js.
// Contoh: <WoStatusBadge :status="wo.status" />
import { computed } from 'vue'
import { getWoStatus } from '../config/workOrder'

const props = defineProps({
  status: { type: String, default: null },
  size: { type: String, default: 'md' }
})
const config = computed(() => getWoStatus(props.status))
</script>

<template>
  <UBadge
    :label="config.label"
    :color="config.color"
    :icon="config.icon"
    :size="size"
    variant="subtle"
  />
</template>
