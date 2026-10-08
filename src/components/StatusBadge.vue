<script setup>
import { computed } from 'vue'
import { getMachineStatus } from '../config/machineStatus'

const props = defineProps({
  // Keadaan mesin dari BE: IDLE, RUNNING, STOP, BREAK, SETUP
  state: { type: String, default: null },
  // Ukuran UBadge: xs, sm, md, lg, xl
  size: { type: String, default: 'md' }
})

const config = computed(() => getMachineStatus(props.state))
</script>

<template>
  <!-- Label teks selalu tampil; warna dan ikon hanya penanda tambahan -->
  <UBadge
    :color="config.color"
    :icon="config.icon"
    :label="config.label"
    :size="size"
    variant="subtle"
  />
</template>
