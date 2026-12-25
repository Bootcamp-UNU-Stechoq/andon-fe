<script setup>
/*
 * Isian jam WIB 24 jam. v-model berupa 'HH:mm', '' selama belum lengkap.
 * Contoh: <TimePicker v-model="state.startTime" class="w-full" />
 */
import { shallowRef, watch } from 'vue'
import { Time } from '@internationalized/date'

const model = defineModel({ type: String, default: '' })

const toTime = value => (/^\d{2}:\d{2}$/.test(value ?? '') ? new Time(...value.split(':').map(Number)) : undefined)
const toText = time => (time ? `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}` : '')

const time = shallowRef(toTime(model.value))
watch(model, (value) => {
  if (toText(time.value) !== value) time.value = toTime(value)
})

function update(value) {
  time.value = value ?? undefined
  model.value = toText(value)
}
</script>

<template>
  <UInputTime
    :model-value="time"
    :hour-cycle="24"
    icon="i-lucide-clock"
    @update:model-value="update"
  />
</template>
