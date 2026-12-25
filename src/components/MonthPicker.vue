<script setup>
/*
 * Pemilih bulan. v-model berupa 'YYYY-MM'.
 * Contoh: <MonthPicker v-model="month" />
 */
import { computed, ref } from 'vue'
import { parseDate } from '@internationalized/date'
import { formatDateOnly } from '../utils/date'

const model = defineModel({ type: String, required: true })
const open = ref(false)

const value = computed(() => (model.value ? parseDate(`${model.value}-01`) : undefined))
const label = computed(() => (model.value ? formatDateOnly(`${model.value}-01`, 'MMMM yyyy') : 'Pilih bulan'))

function pick(date) {
  if (!date) return
  model.value = date.toString().slice(0, 7)
  open.value = false
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ align: 'start' }">
    <UButton
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar"
      trailing-icon="i-lucide-chevron-down"
      :label="label"
      class="data-[state=open]:bg-elevated"
      :ui="{ label: 'flex-1 text-start', trailingIcon: 'text-dimmed' }"
    />
    <template #content>
      <UCalendar
        type="month"
        :model-value="value"
        class="p-2"
        @update:model-value="pick"
      />
    </template>
  </UPopover>
</template>
