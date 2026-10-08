<script setup>
/*
 * Demo Socket.IO /andon untuk P09, BUKAN layar Andon jadi.
 *
 * Alur (lihat docs/KONTRAK-API.md):
 *   tersambung → andon:subscribe 'MC-01' → ack berisi keadaan penuh (setSnapshot)
 *   → selanjutnya andon:change berisi nilai mutlak (applyChange)
 *   → koneksi putus lalu pulih → subscribe ulang, keadaan penuh baru menggantikan semuanya
 *
 * Coba matikan `pnpm mock`: penanda "Data tidak mutakhir" muncul. Nyalakan lagi:
 * layar subscribe ulang dan pulih. Tambahkan ?debug=1 untuk melihat latensi.
 */
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ApiError, fromAck } from '../../api/errors'
import { useSocket } from '../../composables/useSocket'
import { getMachineStatus } from '../../config/machineStatus'
import { useMachineLiveStore } from '../../stores/machineLive'
import { formatWib, hourLabel } from '../../utils/date'
import { formatDuration, formatNumber } from '../../utils/format'

definePage({ meta: { layout: 'kiosk', permission: 'andon:read' } })

const route = useRoute()
const machineCode = String(route.params.machine)
const debug = route.query.debug === '1'

const live = useMachineLiveStore()
const data = computed(() => live.getMachine(machineCode))
const status = computed(() => getMachineStatus(data.value?.state))

// ---------------------------------------------------------------------------
// Socket
// ---------------------------------------------------------------------------

/** @type {import('vue').Ref<ApiError | null>} */
const subscribeError = ref(null)

// Dipanggil setiap kali tersambung: room hilang saat koneksi putus
async function subscribe(socket) {
  try {
    const res = await socket.timeout(5000).emitWithAck('andon:subscribe', machineCode)
    if (!res.ok) {
      subscribeError.value = fromAck(res)
      return
    }
    subscribeError.value = null
    live.setSnapshot(machineCode, res.data)
  } catch {
    // Tidak ada ack dalam 5 detik; dicoba lagi saat tersambung berikutnya
    subscribeError.value = new ApiError({ code: 'TIMEOUT' })
  }
}

const { socket, connected, error: socketError } = useSocket('/andon', { onConnect: subscribe })

watch(connected, value => live.setScreenConnected(value), { immediate: true })

function onChange(change) {
  // Satu socket bisa menerima perubahan beberapa mesin
  if (change.machineCode !== machineCode) return
  live.applyChange(machineCode, change)

  // Playground tersambung lagi: work order atau sesi shift bisa saja baru,
  // dan itu hanya ada di keadaan penuh (asumsi, lihat KONTRAK-API.md)
  if (change.type === 'connection' && change.isConnected) subscribe(socket)
}

// alert:line disiarkan ke semua layar, termasuk untuk mesin lain
const lineAlert = ref(null)

function onLineAlert(payload) {
  lineAlert.value = payload
  if (payload.machineCode === machineCode) {
    live.setAbnormality(machineCode, { ...payload.abnormality, since: payload.since })
  }
}

socket.on('andon:change', onChange)
socket.on('alert:line', onLineAlert)

// Socket dipakai bersama, jadi listener milik halaman ini wajib dilepas
onUnmounted(() => {
  socket.off('andon:change', onChange)
  socket.off('alert:line', onLineAlert)
})

// ---------------------------------------------------------------------------
// Tabel KPI per jam (angka dari BE, FE hanya memformat)
// ---------------------------------------------------------------------------

const hourlyColumns = [
  { accessorKey: 'hourStart', header: 'Jam (WIB)' },
  { accessorKey: 'plan', header: 'Rencana' },
  { accessorKey: 'actual', header: 'Aktual' },
  { accessorKey: 'ng', header: 'NG' },
  { accessorKey: 'abnormalitySec', header: 'Abnormality' }
]
</script>

<template>
  <Teleport defer to="#kiosk-title">
    {{ machineCode }}<span v-if="data" class="font-normal text-muted"> · {{ data.machine.name }}</span>
  </Teleport>
  <Teleport defer to="#kiosk-status">
    <ConnectionBadge :connected="connected" size="xl" />
  </Teleport>

  <div class="flex flex-1 flex-col gap-6">
    <UAlert
      v-if="socketError || subscribeError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="(socketError ?? subscribeError).message"
      :ui="{ title: 'text-xl' }"
    />

    <UAlert
      v-if="lineAlert"
      color="error"
      variant="solid"
      icon="i-lucide-siren"
      :title="`Abnormality di ${lineAlert.machineCode}: ${lineAlert.abnormality.name}`"
      :description="`Sejak ${formatWib(lineAlert.since, 'HH:mm:ss')} WIB`"
      close
      :ui="{ title: 'text-2xl', description: 'text-lg' }"
      @update:open="lineAlert = null"
    />

    <!-- Belum pernah menerima keadaan penuh -->
    <div v-if="!data" class="flex flex-1 items-center justify-center gap-3 text-2xl text-muted">
      <UIcon name="i-lucide-loader-circle" class="size-8 animate-spin" />
      Menghubungkan ke server…
    </div>

    <template v-else>
      <!-- Dua penanda berbeda: layar terputus vs Playground terputus.
           Data lama tetap ditampilkan, tetapi diberi tanda jelas. -->
      <UAlert
        v-if="live.isStale"
        color="warning"
        variant="subtle"
        icon="i-lucide-clock-alert"
        title="Data tidak mutakhir"
        :description="`Layar terputus dari server, mencoba menyambung ulang… Pembaruan terakhir ${formatWib(data.lastUpdatedAt, 'HH:mm:ss')} WIB.`"
        :ui="{ title: 'text-xl', description: 'text-lg' }"
      />
      <UAlert
        v-else-if="live.isSimulatorOffline(machineCode)"
        color="neutral"
        variant="subtle"
        icon="i-lucide-unplug"
        title="Simulator terputus"
        description="Operator Playground mesin ini tidak tersambung. Angka tidak akan berubah sampai tersambung kembali."
        :ui="{ title: 'text-xl', description: 'text-lg' }"
      />

      <!-- Keadaan besar: warna + ikon + teks -->
      <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl p-6 ring" :class="status.panelClass">
        <div class="flex items-center gap-4">
          <UIcon :name="status.icon" class="size-16" :class="status.iconClass" />
          <div>
            <p class="text-6xl font-bold text-highlighted">
              {{ status.label }}
            </p>
            <p v-if="data.since" class="text-lg text-muted">
              sejak {{ formatWib(data.since, 'HH:mm:ss') }} WIB
              <span v-if="data.abnormality"> · {{ data.abnormality.name }}</span>
            </p>
          </div>
        </div>
        <div class="text-right text-lg text-muted">
          <template v-if="data.workOrder">
            <p class="font-medium text-highlighted">
              {{ data.workOrder.number }}
            </p>
            <p>{{ data.workOrder.partNumber }} · {{ data.workOrder.partName }}</p>
          </template>
          <p v-else>
            Belum ada work order berjalan
          </p>
          <p>Pembaruan terakhir {{ formatWib(data.lastUpdatedAt, 'HH:mm:ss') }} WIB</p>
        </div>
      </div>

      <div class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          label="Output"
          :value="data.output"
          :target="data.workOrder?.planQty ?? null"
          unit="pcs"
          icon="i-lucide-package"
          size="xl"
        />
        <KpiCard
          label="Cycle time aktual"
          :value="data.lastCtSec"
          :target="data.workOrder?.plannedCtSec ?? null"
          :formatter="value => formatNumber(value, { digits: 1 })"
          unit="detik"
          icon="i-lucide-timer"
          size="xl"
        />
        <KpiCard
          label="Downtime"
          :value="data.downtimeSec"
          :formatter="formatDuration"
          icon="i-lucide-octagon-pause"
          size="xl"
        />
      </div>

      <UTable :data="data.hourly" :columns="hourlyColumns" class="shrink-0">
        <template #hourStart-cell="{ row }">
          {{ hourLabel(row.original.hourStart) }}
        </template>
        <template #abnormalitySec-cell="{ row }">
          {{ formatDuration(row.original.abnormalitySec) }}
        </template>
        <template #empty>
          Belum ada data per jam.
        </template>
      </UTable>

      <UPageCard v-if="debug" title="Debug" variant="subtle">
        <dl class="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm sm:grid-cols-4">
          <dt class="text-muted">
            Latensi (serverTime − occurredAt)
          </dt>
          <dd>{{ data.latencyMs === null ? '-' : `${formatNumber(data.latencyMs)} ms` }}</dd>
          <dt class="text-muted">
            serverTime terakhir
          </dt>
          <dd>{{ data.lastUpdatedAt }}</dd>
          <dt class="text-muted">
            Socket layar
          </dt>
          <dd>{{ connected ? 'tersambung' : 'terputus' }}</dd>
          <dt class="text-muted">
            Simulator
          </dt>
          <dd>{{ data.isConnected ? 'tersambung' : 'terputus' }}</dd>
        </dl>
      </UPageCard>
    </template>
  </div>
</template>
