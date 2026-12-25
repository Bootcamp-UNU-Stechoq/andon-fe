<script setup>
/*
 * Unggah rencana bulanan dari Excel, dua langkah (P06 bagian 2):
 *   1. Pratinjau: BE memvalidasi per baris, tidak menyimpan apa pun
 *   2. Simpan: BE memvalidasi ulang lalu menyimpan seluruhnya atau tidak sama sekali
 *
 * Tombol Simpan dikunci bila ada baris bermasalah. BE tetap pengaman utama
 * (422 PLAN_HAS_ERRORS); FE hanya mencegah request yang pasti ditolak.
 *
 * Format berkas: sheet pertama, baris 1 judul kolom
 *   Tanggal | Mesin | Part | Shift | Rencana | CT (detik) | Dandori (menit)
 * Contoh berkas ada di docs/contoh/.
 */
import { computed, ref, watch } from 'vue'
import * as monthlyPlansApi from '../../api/monthlyPlans'
import LoadError from '../../components/LoadError.vue'
import MonthPicker from '../../components/MonthPicker.vue'
import PageNavbar from '../../components/PageNavbar.vue'
import { formatNumber } from '../../utils/format'
import { formatDateOnly, todayWib } from '../../utils/date'

definePage({ meta: { title: 'Rencana bulanan', permission: 'workorder:write' } })

const toast = useToast()

// Bulan depan sebagai bawaan (YYYY-MM); rencana biasanya disusun sebelum bulannya mulai.
// Dihitung dari tanggal WIB, bukan jam browser, agar tanggal 31 malam tetap benar.
function nextMonth() {
  const [year, month] = todayWib().split('-').map(Number)
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
}

const month = ref(nextMonth())
const file = ref(null)
const rows = ref([])
const shownRows = ref('all') // 'all' | 'errors'
const busy = ref(false)
const previewError = ref(null) // berkas ditolak seluruhnya (format, kolom hilang)
const saved = ref(null) // hasil simpan terakhir, untuk langkah 3

const monthLabel = computed(() => formatDateOnly(`${month.value}-01`, 'MMMM yyyy'))

const STEPS = [
  { value: 'file', title: 'Pilih berkas', description: 'Bulan dan berkas Excel', icon: 'i-lucide-file-up' },
  { value: 'review', title: 'Periksa', description: 'Hasil validasi per baris', icon: 'i-lucide-list-checks' },
  { value: 'done', title: 'Tersimpan', description: 'Siap dibentuk menjadi WO', icon: 'i-lucide-check' }
]
const step = computed(() => (saved.value ? 'done' : rows.value.length ? 'review' : 'file'))

const columns = [
  { accessorKey: 'line', header: 'Baris' },
  { accessorKey: 'date', header: 'Tanggal', cell: ({ row }) => row.original.date ? formatDateOnly(row.original.date) : '-' },
  { accessorKey: 'machineCode', header: 'Mesin' },
  { accessorKey: 'partNumber', header: 'Part' },
  { accessorKey: 'shiftName', header: 'Shift' },
  { accessorKey: 'plannedQty', header: 'Rencana', meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { accessorKey: 'plannedCtSec', header: 'CT (detik)', meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { accessorKey: 'plannedDandoriMin', header: 'Dandori (menit)', meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { id: 'result', header: 'Hasil validasi' }
]

const errorCount = computed(() => rows.value.filter(row => row.errors.length > 0).length)
const shown = computed(() => (shownRows.value === 'errors' ? rows.value.filter(row => row.errors.length > 0) : rows.value))
const tabs = computed(() => [
  { label: 'Semua', value: 'all', badge: formatNumber(rows.value.length) },
  { label: 'Bermasalah', value: 'errors', badge: { label: formatNumber(errorCount.value), color: errorCount.value ? 'error' : 'neutral', variant: errorCount.value ? 'solid' : 'outline' } }
])

// UFileUpload bisa mengembalikan array; BE hanya menerima satu berkas
const selectedFile = computed(() => (Array.isArray(file.value) ? file.value[0] ?? null : file.value))

// Berkas atau bulan berganti → pratinjau lama tidak berlaku lagi, sehingga
// tidak mungkin menyimpan berkas B dengan pratinjau milik berkas A
watch([file, month], () => {
  rows.value = []
  shownRows.value = 'all'
  previewError.value = null
})

async function preview() {
  busy.value = true
  previewError.value = null
  try {
    rows.value = (await monthlyPlansApi.preview(selectedFile.value, month.value)).rows
    // Yang perlu dilihat lebih dulu adalah baris yang salah
    if (errorCount.value) shownRows.value = 'errors'
  } catch (err) {
    previewError.value = err
  } finally {
    busy.value = false
  }
}

async function commit() {
  busy.value = true
  try {
    const result = await monthlyPlansApi.commit(selectedFile.value, month.value)
    saved.value = result
    file.value = null // watcher di atas mengosongkan pratinjau
  } catch (err) {
    toast.add({ title: 'Tidak disimpan', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}

// Kembali ke langkah 1; bulan dibiarkan karena biasanya sama
function restart() {
  saved.value = null
  file.value = null
  rows.value = []
}

const downloading = ref(false)

async function downloadTemplate() {
  downloading.value = true
  try {
    const url = URL.createObjectURL(await monthlyPlansApi.template())
    const link = Object.assign(document.createElement('a'), { href: url, download: 'templat-rencana-bulanan.xlsx' })
    link.click()
    URL.revokeObjectURL(url)
  } catch (err) {
    toast.add({ title: 'Templat gagal diunduh', description: err.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="monthly-plan-upload">
    <template #header>
      <PageNavbar title="Rencana bulanan">
        <UButton
          label="Unduh templat"
          aria-label="Unduh templat Excel"
          icon="i-lucide-download"
          color="neutral"
          variant="outline"
          :ui="{ label: 'hidden sm:inline' }"
          :loading="downloading"
          @click="downloadTemplate"
        />
      </PageNavbar>
    </template>

    <template #body>
      <!-- Penunjuk posisi; pindah langkah lewat tombol di bawah -->
      <UStepper
        :model-value="step"
        :items="STEPS"
        size="sm"
        class="pointer-events-none mx-auto w-full max-w-3xl"
        :ui="{ description: 'hidden sm:block' }"
        inert
      />

      <!-- 1. Pilih berkas -->
      <UCard v-if="step === 'file'" class="mx-auto w-full max-w-3xl" :ui="{ body: 'flex flex-col gap-5' }">
        <UFormField label="Bulan rencana" help="Rencana bulan ini yang sudah tersimpan akan diganti seluruhnya." required>
          <MonthPicker v-model="month" class="w-full sm:w-56" />
        </UFormField>
        <UFormField label="Berkas Excel" required>
          <UFileUpload
            v-model="file"
            accept=".xlsx"
            icon="i-lucide-file-spreadsheet"
            label="Seret berkas ke sini atau klik untuk memilih"
            description="Berkas .xlsx, maksimal 2 MB. Kolom: Tanggal, Mesin, Part, Shift, Rencana, CT (detik), Dandori (menit)"
            layout="list"
            class="min-h-44 w-full"
          />
        </UFormField>

        <LoadError
          v-if="previewError"
          title="Berkas tidak bisa dibaca"
          :error="previewError"
          :retry="false"
        />

        <template #footer>
          <div class="flex justify-end">
            <UButton
              label="Periksa berkas"
              trailing-icon="i-lucide-arrow-right"
              :disabled="!selectedFile || !month"
              :loading="busy"
              @click="preview"
            />
          </div>
        </template>
      </UCard>

      <!-- 2. Periksa -->
      <template v-else-if="step === 'review'">
        <UAlert
          v-if="errorCount"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="`${formatNumber(errorCount)} dari ${formatNumber(rows.length)} baris bermasalah`"
          description="Belum ada yang disimpan. Perbaiki di Excel lalu unggah ulang; nomor di kolom Baris sama dengan nomor baris di Excel."
        />
        <UAlert
          v-else
          color="success"
          variant="subtle"
          icon="i-lucide-circle-check"
          :title="`${formatNumber(rows.length)} baris siap disimpan untuk ${monthLabel}`"
          :description="selectedFile?.name"
        />

        <div class="flex flex-wrap items-center justify-between gap-3">
          <UTabs
            v-model="shownRows"
            :items="tabs"
            :content="false"
            color="neutral"
            size="sm"
            class="w-full sm:w-auto"
          />
          <div class="flex gap-2">
            <UButton
              label="Ganti berkas"
              icon="i-lucide-arrow-left"
              color="neutral"
              variant="outline"
              :disabled="busy"
              @click="restart"
            />
            <UButton
              label="Simpan semua"
              icon="i-lucide-save"
              :disabled="errorCount > 0"
              :loading="busy"
              @click="commit"
            />
          </div>
        </div>

        <UTable :data="shown" :columns="columns" class="shrink-0">
          <template #result-cell="{ row }">
            <UBadge
              v-if="!row.original.errors.length"
              color="success"
              variant="subtle"
              icon="i-lucide-check"
              label="OK"
            />
            <ul v-else class="flex flex-col gap-1 text-sm whitespace-normal text-error">
              <li v-for="message in row.original.errors" :key="message" class="flex gap-1.5">
                <UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0" />
                {{ message }}
              </li>
            </ul>
          </template>
          <template #empty>
            <UEmpty
              icon="i-lucide-circle-check"
              title="Tidak ada baris bermasalah"
              variant="naked"
              size="sm"
            />
          </template>
        </UTable>
      </template>

      <!-- 3. Tersimpan -->
      <UEmpty
        v-else
        icon="i-lucide-circle-check"
        :title="`${formatNumber(saved.rowCount)} baris rencana ${formatDateOnly(`${saved.month}-01`, 'MMMM yyyy')} tersimpan`"
        :description="saved.replacedCount > 0 ? `Menggantikan ${formatNumber(saved.replacedCount)} baris rencana lama. Langkah berikutnya: bentuk work order per tanggal.` : 'Langkah berikutnya: bentuk work order per tanggal.'"
        :actions="[
          { label: 'Bentuk work order', icon: 'i-lucide-calendar-plus', to: '/work-orders?action=generate' },
          { label: 'Unggah berkas lain', icon: 'i-lucide-file-up', color: 'neutral', variant: 'outline', onClick: restart }
        ]"
        class="mx-auto w-full max-w-3xl"
      />
    </template>
  </UDashboardPanel>
</template>
