<script setup>
/*
 * Akhiri paksa shift yang ditinggalkan operator (workorder:approve).
 *
 * Waktu selesai diisi supervisor, karena bila memakai "sekarang", jam kosong
 * setelah operator pulang ikut dihitung sebagai waktu kerja dan menurunkan OEE.
 * Bawaannya saran dari BE (aktivitas terakhir atau jam selesai shift).
 *
 * Contoh:
 *   <ForceFinishModal v-model:open="open" :row="row" @finished="reload" />
 *   row = satu baris GET /andon/overview yang punya session
 */
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import { z } from 'zod'
import * as shiftSessionsApi from '../api/shiftSessions'
import { formatWib, wibToUtc } from '../utils/date'
import { setFormErrors } from '../utils/formErrors'
import DatePicker from './DatePicker.vue'
import TimePicker from './TimePicker.vue'

const open = defineModel('open', { type: Boolean, default: false })
const props = defineProps({ row: { type: Object, default: null } })
const emit = defineEmits(['finished'])

const toast = useToast()
const form = useTemplateRef('form')
// finishedAt = 'yyyy-MM-ddTHH:mm' WIB, digabung dari dua isian tanggal dan jam
const state = reactive({ date: '', time: '', reason: '' })
const formState = computed(() => ({
  finishedAt: state.date && state.time ? `${state.date}T${state.time}` : '',
  reason: state.reason
}))
const saving = ref(false)
const errorMessage = ref('')

const schema = z.object({
  finishedAt: z.string().min(1, 'Waktu selesai wajib diisi'),
  reason: z.string().trim().min(1, 'Alasan wajib diisi').max(500, 'Maksimal 500 karakter')
})

// 'yyyy-MM-ddTHH:mm' selalu dibaca sebagai WIB
const toLocal = iso => formatWib(iso, 'yyyy-MM-dd\'T\'HH:mm')

// Jam di layar hanya sampai menit, sedangkan saran BE sampai detik. Bila
// supervisor tidak mengubahnya, kirim saran aslinya: 10:15:37 yang dibulatkan
// ke 10:15 akan ditolak karena mendahului Shoot terakhir.
let suggested = { local: '', iso: '' }

function toIso(local) {
  if (local === suggested.local) return suggested.iso
  const [date, time] = local.split('T')
  return wibToUtc(date, time)
}

const description = computed(() => {
  const { session, workOrder, machine } = props.row ?? {}
  if (!session) return undefined
  return `${machine.code} · ${workOrder?.number ?? ''} · ${session.operatorName ?? 'tanpa operator'}, mulai ${formatWib(session.startedAt, 'dd MMM HH:mm')} WIB`
})

watch(open, (isOpen) => {
  if (!isOpen || !props.row?.session) return
  const iso = props.row.session.suggestedFinishAt ?? new Date().toISOString()
  suggested = { iso, local: toLocal(iso) }
  ;[state.date, state.time] = suggested.local.split('T')
  state.reason = ''
  errorMessage.value = ''
})

async function onSubmit(event) {
  saving.value = true
  errorMessage.value = ''
  try {
    await shiftSessionsApi.forceFinish(props.row.session.id, {
      reason: event.data.reason,
      finishedAt: toIso(event.data.finishedAt)
    })
    open.value = false
    toast.add({ title: `Shift ${props.row.machine.code} diakhiri`, color: 'success', icon: 'i-lucide-check' })
    emit('finished')
  } catch (error) {
    if (error.code === 'INVALID_TIME' && error.details) {
      const { earliest, latest } = error.details
      form.value?.setErrors([{
        name: 'finishedAt',
        message: `Harus setelah ${formatWib(earliest, 'dd MMM HH:mm:ss')} (kejadian terakhir) dan paling lambat ${formatWib(latest, 'dd MMM HH:mm')} WIB`
      }])
      return
    }
    if (setFormErrors(form.value, error, { REASON_REQUIRED: 'reason' })) return
    errorMessage.value = error.message
    // Sudah diakhiri dari tempat lain: daftar di halaman perlu dimuat ulang
    if (error.code === 'SESSION_CLOSED') emit('finished')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Akhiri paksa shift"
    :description="description"
    :dismissible="!saving"
    :ui="{ footer: 'justify-end' }"
  >
    <template #body>
      <UForm
        id="force-finish-form"
        ref="form"
        :schema="schema"
        :state="formState"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UAlert
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          title="Tidak bisa dibatalkan"
          description="Work order menjadi Selesai dan OEE shift ini dikunci. Data di tablet operator yang belum terkirim akan ditolak."
        />
        <UFormField
          label="Waktu selesai (WIB)"
          name="finishedAt"
          help="Saran: jam selesai shift atau kejadian terakhir di mesin. Jam setelah ini tidak dihitung sebagai waktu kerja."
          required
        >
          <div class="grid grid-cols-2 gap-2">
            <DatePicker v-model="state.date" aria-label="Tanggal selesai" class="w-full" />
            <TimePicker v-model="state.time" aria-label="Jam selesai" class="w-full" />
          </div>
        </UFormField>
        <UFormField
          label="Alasan"
          name="reason"
          :hint="`${state.reason.length}/500`"
          required
        >
          <UTextarea
            v-model="state.reason"
            :rows="3"
            :maxlength="500"
            autoresize
            placeholder="Contoh: operator pulang tanpa menekan Finish shift"
            class="w-full"
          />
        </UFormField>
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        label="Batal"
        color="neutral"
        variant="outline"
        @click="open = false"
      />
      <UButton
        type="submit"
        form="force-finish-form"
        label="Akhiri shift"
        icon="i-lucide-flag"
        color="error"
        :loading="saving"
      />
    </template>
  </UModal>
</template>
