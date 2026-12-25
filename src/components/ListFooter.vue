<script setup>
/*
 * Kaki daftar berhalaman: rentang baris yang tampil, jumlah per halaman, dan
 * pindah halaman. Pasangan useCrudList.
 *
 * Contoh:
 *   <ListFooter v-model:page="page" v-model:limit="limit" :total="meta.total" noun="work order" />
 */
import { computed } from 'vue'
import { formatNumber } from '../utils/format'

const page = defineModel('page', { type: Number, required: true })
const limit = defineModel('limit', { type: Number, default: 20 })
const props = defineProps({
  total: { type: Number, required: true },
  noun: { type: String, default: 'baris' }
})

const LIMITS = [10, 20, 50, 100].map(value => ({ label: `${value} per halaman`, value }))

const summary = computed(() => {
  if (props.total === 0) return `Tidak ada ${props.noun}`
  const from = (page.value - 1) * limit.value + 1
  const to = Math.min(page.value * limit.value, props.total)
  return `${formatNumber(from)}–${formatNumber(to)} dari ${formatNumber(props.total)} ${props.noun}`
})

function changeLimit(value) {
  page.value = 1
  limit.value = value
}
</script>

<template>
  <div class="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
    <p class="text-sm text-muted tabular-nums">
      {{ summary }}
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <USelect
        v-if="total > 10"
        :model-value="limit"
        :items="LIMITS"
        color="neutral"
        variant="ghost"
        aria-label="Jumlah baris per halaman"
        class="hidden sm:inline-flex"
        @update:model-value="changeLimit"
      />
      <UPagination
        v-if="total > limit"
        v-model:page="page"
        :total="total"
        :items-per-page="limit"
        :sibling-count="1"
      />
    </div>
  </div>
</template>
