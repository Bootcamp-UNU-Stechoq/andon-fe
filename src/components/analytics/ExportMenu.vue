<script setup>
/*
 * Tombol "Unduh" di bilah judul laporan: grafik (PNG) atau tabelnya (Excel).
 *
 * Contoh:
 *   <ExportMenu :disabled="series.length === 0" @png="…" @xlsx="onExportXlsx" />
 */
import { computed } from 'vue'

defineProps({ disabled: { type: Boolean, default: false } })
const emit = defineEmits(['png', 'xlsx'])

const items = computed(() => [
  { label: 'Tabel Excel (.xlsx)', icon: 'i-lucide-file-spreadsheet', onSelect: () => emit('xlsx') },
  { label: 'Grafik (.png)', icon: 'i-lucide-image-down', onSelect: () => emit('png') }
])
</script>

<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }" :disabled="disabled">
    <UButton
      label="Unduh"
      aria-label="Unduh laporan"
      icon="i-lucide-download"
      trailing-icon="i-lucide-chevron-down"
      color="neutral"
      variant="outline"
      :ui="{ label: 'hidden sm:inline', trailingIcon: 'hidden sm:inline' }"
      :disabled="disabled"
    />
  </UDropdownMenu>
</template>
