<script setup>
/*
 * Penanda koneksi socket, dengan jumlah antrean bila ada.
 * Status ditulis dengan teks dan ikon, tidak hanya warna.
 *
 * Contoh:
 *   <ConnectionBadge :connected="connected" />
 *   <ConnectionBadge :connected="connected" :pending-count="pendingCount" size="xl" />
 */
import { computed } from 'vue'

const props = defineProps({
  connected: { type: Boolean, required: true },
  // Jumlah event yang belum di-ack; null = tidak ditampilkan
  pendingCount: { type: Number, default: null },
  // Ukuran UBadge: md untuk dashboard, xl untuk layar kiosk
  size: { type: String, default: 'md' }
})

const label = computed(() => {
  const status = props.connected ? 'Terhubung' : 'Terputus'
  return props.pendingCount === null ? status : `${status} · Antrean ${props.pendingCount}`
})

// Terhubung tetapi masih ada antrean = sedang mengejar ketertinggalan
const color = computed(() => {
  if (!props.connected) return 'error'
  return props.pendingCount > 0 ? 'warning' : 'success'
})
</script>

<template>
  <UBadge
    :color="color"
    :icon="connected ? 'i-lucide-wifi' : 'i-lucide-wifi-off'"
    :label="label"
    :size="size"
    variant="subtle"
    class="tabular-nums"
  />
</template>
