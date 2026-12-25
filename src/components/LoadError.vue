<script setup>
/*
 * Data gagal dimuat: pesan dari BE dan tombol coba lagi. Satu bentuk untuk
 * semua halaman.
 *
 * Contoh:
 *   <LoadError v-if="error" title="Daftar shift gagal dimuat" :error="error" @retry="reload" />
 */
defineProps({
  title: { type: String, required: true },
  error: { type: Object, required: true },
  loading: { type: Boolean, default: false },
  retry: { type: Boolean, default: true }
})
const emit = defineEmits(['retry'])
</script>

<template>
  <UAlert
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    :title="title"
    :description="error.message"
    :actions="retry ? [{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', color: 'error', variant: 'outline', loading, onClick: () => emit('retry') }] : undefined"
  />
</template>
