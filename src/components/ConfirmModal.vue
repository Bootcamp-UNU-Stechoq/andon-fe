<script setup>
/*
 * Konfirmasi satu aksi, dibuka lewat useConfirm() (composables/useConfirm.js).
 * `action` dijalankan di dalam modal: tombolnya memuat sampai selesai, dan
 * modal tetap terbuka bila gagal supaya pesan toast terbaca dengan konteksnya.
 */
import { ref } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: undefined },
  confirmLabel: { type: String, default: 'Ya, lanjutkan' },
  color: { type: String, default: 'error' },
  action: { type: Function, default: null }
})
const emit = defineEmits(['close'])

const running = ref(false)

async function confirm() {
  running.value = true
  try {
    if (await props.action?.() !== false) emit('close', true)
  } finally {
    running.value = false
  }
}
</script>

<template>
  <UModal
    :title="title"
    :description="description"
    :dismissible="!running"
    :close="{ onClick: () => emit('close', false) }"
    :ui="{ footer: 'justify-end' }"
  >
    <template #footer>
      <UButton
        label="Batal"
        color="neutral"
        variant="outline"
        :disabled="running"
        @click="emit('close', false)"
      />
      <UButton
        :label="confirmLabel"
        :color="color"
        :loading="running"
        autofocus
        @click="confirm"
      />
    </template>
  </UModal>
</template>
