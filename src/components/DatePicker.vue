<script setup>
/*
 * Isian satu tanggal: ketik langsung atau pilih dari kalender (pola
 * "InputDate + Calendar" di dokumentasi Nuxt UI). Pengganti input
 * type="date" bawaan peramban, yang formatnya mengikuti bahasa komputer.
 *
 * v-model berupa tanggal produksi WIB 'YYYY-MM-DD', '' bila kosong.
 *
 * Contoh:
 *   <DatePicker v-model="filters.productionDate" clearable aria-label="Tanggal produksi" />
 */
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { parseDate } from '@internationalized/date'

defineOptions({ inheritAttrs: false })

const model = defineModel({ type: String, default: '' })
defineProps({
  clearable: { type: Boolean, default: false },
  size: { type: String, default: 'md' },
  icon: { type: String, default: undefined },
  // Teks di depan isian, misalnya 'Dari', bila tidak ada label di atasnya
  prefix: { type: String, default: '' }
})

const open = ref(false)
const input = useTemplateRef('input')
// Kalender menempel ke segmen hari; $el UInputDate sendiri bukan elemen DOM
const anchor = computed(() => input.value?.inputsRef?.[0]?.$el)

const toDate = value => (/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? parseDate(value) : undefined)
// Tanggal yang baru diketik sebagian belum dikirim ke v-model
const date = shallowRef(toDate(model.value))
watch(model, (value) => {
  if ((date.value?.toString() ?? '') !== value) date.value = toDate(value)
})

const selected = computed({
  get: () => date.value,
  set: (value) => {
    date.value = value ?? undefined
    model.value = value?.toString() ?? ''
  }
})

function pick(value) {
  selected.value = value
  open.value = false
}
</script>

<template>
  <UInputDate
    ref="input"
    v-model="selected"
    :size="size"
    :icon="icon"
    v-bind="$attrs"
    :ui="prefix ? { base: 'ps-16' } : undefined"
  >
    <template v-if="prefix" #leading>
      <span class="text-sm text-muted">{{ prefix }}</span>
    </template>
    <template #trailing>
      <UButton
        v-if="clearable && model"
        color="neutral"
        variant="link"
        size="sm"
        icon="i-lucide-x"
        aria-label="Hapus tanggal"
        class="px-0"
        @click="selected = undefined"
      />
      <UPopover v-model:open="open" :reference="anchor" :content="{ align: 'start' }">
        <UButton
          color="neutral"
          variant="link"
          size="sm"
          icon="i-lucide-calendar"
          aria-label="Buka kalender"
          class="px-0"
        />
        <template #content>
          <UCalendar :model-value="date" class="p-2" @update:model-value="pick" />
        </template>
      </UPopover>
    </template>
  </UInputDate>
</template>
