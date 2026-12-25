<script setup>
// Status aktif/nonaktif masterdata: titik warna dan teks.
// Contoh: <ActiveBadge :active="row.isActive" />
defineProps({ active: { type: Boolean, default: false } })
</script>

<template>
  <UBadge
    :label="active ? 'Aktif' : 'Nonaktif'"
    :color="active ? 'success' : 'neutral'"
    :icon="active ? 'i-lucide-circle-check' : 'i-lucide-circle-minus'"
    variant="subtle"
  />
</template>
