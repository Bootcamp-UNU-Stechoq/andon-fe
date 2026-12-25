<script setup>
/*
 * Barisan KpiCard: dua kolom di ponsel, satu bilah rapat di layar lebar
 * (pola HomeStats template dashboard Nuxt UI).
 *
 * Contoh:
 *   <KpiGrid :loading="!summary"><KpiCard … /> …</KpiGrid>
 */
defineProps({
  loading: { type: Boolean, default: false },
  columns: { type: Number, default: 4 }
})

// Nama kelas ditulis lengkap agar dikenali Tailwind
const COLUMNS = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' }
</script>

<template>
  <UPageGrid class="grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 lg:gap-px" :class="COLUMNS[columns]" :aria-busy="loading">
    <template v-if="loading">
      <USkeleton v-for="n in columns" :key="n" class="h-32 lg:rounded-none lg:first:rounded-l-lg lg:last:rounded-r-lg" />
    </template>
    <slot v-else />
  </UPageGrid>
</template>
