<script setup>
/*
 * Isian kata sandi dengan tombol tampilkan/sembunyikan.
 * Contoh: <PasswordInput v-model="state.password" autocomplete="current-password" />
 */
import { ref } from 'vue'

const model = defineModel({ type: String, default: '' })

defineProps({
  autocomplete: { type: String, default: 'current-password' },
  size: { type: String, default: 'md' }
})

const visible = ref(false)
</script>

<template>
  <UInput
    v-model="model"
    :type="visible ? 'text' : 'password'"
    :autocomplete="autocomplete"
    :size="size"
    class="w-full"
    :ui="{ trailing: 'pe-1' }"
  >
    <template #trailing>
      <UButton
        color="neutral"
        variant="link"
        size="sm"
        :icon="visible ? 'i-lucide-eye-off' : 'i-lucide-eye'"
        :aria-label="visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'"
        :aria-pressed="visible"
        @click="visible = !visible"
      />
    </template>
  </UInput>
</template>
