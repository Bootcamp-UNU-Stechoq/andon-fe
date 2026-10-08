<script setup>
/*
 * Pemilih rentang tanggal dengan preset, diadaptasi dari HomeDateRangePicker
 * template (docs/referensi-template/HomeDateRangePicker.vue).
 *
 * v-model berisi tanggal produksi WIB dalam format 'yyyy-MM-dd', dengan
 * nama yang sama dengan parameter laporan BE:
 *   <DateRangeFilter v-model="range" />   // range = { from: '2026-10-01', to: '2026-10-07' }
 * Format string dipilih agar mudah disimpan di query URL dan dikirim ke API.
 *
 * BE menolak rentang lebih dari 92 hari (400 INVALID_FILTER), jadi rentang
 * seperti itu sudah ditolak di sini sebelum API dipanggil.
 */
import { computed, ref, watch } from 'vue'
import { DateFormatter, parseDate, startOfMonth, today } from '@internationalized/date'
import { TIMEZONE } from '../utils/date'

const model = defineModel({ type: Object, required: true })

const MAX_DAYS = 92

const formatter = new DateFormatter('id-ID', { dateStyle: 'medium', timeZone: TIMEZONE })

// Preset dihitung saat diklik agar "hari ini" selalu tanggal terkini di WIB
const presets = [
  { label: 'Hari ini', range: () => ({ start: today(TIMEZONE), end: today(TIMEZONE) }) },
  { label: '7 hari terakhir', range: () => ({ start: today(TIMEZONE).subtract({ days: 6 }), end: today(TIMEZONE) }) },
  { label: '30 hari terakhir', range: () => ({ start: today(TIMEZONE).subtract({ days: 29 }), end: today(TIMEZONE) }) },
  { label: 'Bulan ini', range: () => ({ start: startOfMonth(today(TIMEZONE)), end: today(TIMEZONE) }) }
]

function toModel(range) {
  return { from: range.start.toString(), to: range.end.toString() }
}

// UCalendar memakai objek CalendarDate dengan { start, end }. Saat memilih
// rentang, klik pertama hanya mengisi `start`. Pilihan setengah jadi ini
// disimpan di `draft` dan baru dikirim ke v-model setelah keduanya terisi.
const draft = ref(null)
const rangeError = ref('')

watch(model, (value) => {
  draft.value = {
    start: value.from ? parseDate(value.from) : undefined,
    end: value.to ? parseDate(value.to) : undefined
  }
}, { immediate: true })

function onCalendarUpdate(value) {
  draft.value = value
  rangeError.value = ''
  if (!value?.start || !value?.end) return

  // compare() menghasilkan selisih hari; +1 karena kedua ujung ikut dihitung
  if (value.end.compare(value.start) + 1 > MAX_DAYS) {
    rangeError.value = `Rentang maksimal ${MAX_DAYS} hari`
    return
  }
  model.value = toModel(value)
}

function selectPreset(preset) {
  rangeError.value = ''
  model.value = toModel(preset.range())
}

function isPresetActive(preset) {
  const range = toModel(preset.range())
  return range.from === model.value.from && range.to === model.value.to
}

const label = computed(() => {
  const active = presets.find(isPresetActive)
  if (active) return active.label
  if (!model.value.from || !model.value.to) return 'Pilih tanggal'

  const start = formatter.format(parseDate(model.value.from).toDate(TIMEZONE))
  const end = formatter.format(parseDate(model.value.to).toDate(TIMEZONE))
  return start === end ? start : `${start} – ${end}`
})
</script>

<template>
  <UPopover :content="{ align: 'start' }" :modal="true">
    <UButton
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar"
      trailing-icon="i-lucide-chevron-down"
      :label="label"
      class="data-[state=open]:bg-elevated"
    />

    <template #content>
      <div class="flex items-stretch sm:divide-x divide-default">
        <div class="hidden flex-col justify-center sm:flex">
          <UButton
            v-for="preset in presets"
            :key="preset.label"
            :label="preset.label"
            color="neutral"
            variant="ghost"
            class="rounded-none px-4"
            :class="[isPresetActive(preset) ? 'bg-elevated' : 'hover:bg-elevated/50']"
            @click="selectPreset(preset)"
          />
        </div>

        <div class="p-2">
          <UCalendar
            :model-value="draft"
            :number-of-months="2"
            range
            @update:model-value="onCalendarUpdate"
          />
          <p v-if="rangeError" class="px-2 pt-2 text-sm text-error">
            {{ rangeError }}
          </p>
        </div>
      </div>
    </template>
  </UPopover>
</template>
