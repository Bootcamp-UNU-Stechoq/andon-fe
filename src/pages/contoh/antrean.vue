<script setup>
/*
 * Demo useEventQueue untuk P06–P07 (login sebagai operator@contoh.id).
 *
 * Skenario uji:
 *   1. Pilih work order lalu "Mulai shift" (REST POST /shift-sessions)
 *   2. Tekan "Putuskan koneksi" (atau matikan `pnpm mock`)
 *   3. Tekan Shoot lima kali → antrean 5, tersimpan di localStorage
 *   4. Muat ulang halaman → antrean tetap 5
 *   5. Tekan "Sambungkan" → antrean terkirim berurutan, output dari ack = 5,
 *      dan "Shoot tersimpan di server" juga 5
 *
 * Mode Offline di DevTools browser tidak selalu memutus WebSocket yang sudah
 * terbuka, jadi pakai tombol "Putuskan koneksi" atau matikan server tiruan.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import * as shiftSessionsApi from '../../api/shiftSessions'
import * as workOrdersApi from '../../api/workOrders'
import { listOptions } from '../../api/lookups'
import { useEventQueue } from '../../composables/useEventQueue'
import { formatWib } from '../../utils/date'
import { formatNumber } from '../../utils/format'

definePage({ meta: { title: 'Contoh antrean', permission: 'production:operate' } })

const toast = useToast()

// ---------------------------------------------------------------------------
// 1. Sesi shift (REST)
// ---------------------------------------------------------------------------

// Sesi disimpan di localStorage agar demo tetap berjalan setelah muat ulang.
// Playground sungguhan perlu cara melanjutkan sesi dari BE (lihat KONTRAK-API.md).
const session = useLocalStorage('andon.demo.session', null, { serializer: { read: JSON.parse, write: JSON.stringify } })

// Nilai output dan keadaan mesin SELALU diambil dari ack server, bukan
// dihitung sendiri, karena server yang tahu event mana yang benar-benar tersimpan
const output = ref(null)
const machineState = ref(null)

const workOrders = ref([])
const abnormalities = ref([])
const selectedWorkOrderId = ref(null)
const selectedAbnormalityId = ref(null)
const loadError = ref(null)
const starting = ref(false)
const finishing = ref(false)

async function loadOptions() {
  loadError.value = null
  try {
    const [orders, abnormalityOptions] = await Promise.all([
      workOrdersApi.list({ status: 'APPROVED' }),
      listOptions('/abnormalities', row => row.name)
    ])
    workOrders.value = orders.rows.map(row => ({ label: `${row.number} · ${row.machine.code} · ${row.item.partName}`, value: row.id, row }))
    abnormalities.value = abnormalityOptions
    selectedWorkOrderId.value ??= workOrders.value[0]?.value ?? null
    selectedAbnormalityId.value ??= abnormalities.value[0]?.value ?? null
  } catch (error) {
    loadError.value = error
  }
}

async function startShift() {
  const workOrder = workOrders.value.find(option => option.value === selectedWorkOrderId.value)?.row
  starting.value = true
  try {
    const started = await shiftSessionsApi.start(workOrder.id)
    session.value = { id: started.id, workOrderNumber: workOrder.number, machineCode: workOrder.machine.code }
    output.value = null
    machineState.value = null
  } catch (error) {
    if (error.code === 'MACHINE_BUSY' && error.details?.shiftSessionId) {
      // Mesin masih punya sesi terbuka (misalnya dari percobaan sebelumnya): lanjutkan saja
      session.value = { id: error.details.shiftSessionId, workOrderNumber: workOrder.number, machineCode: workOrder.machine.code }
      toast.add({ title: 'Melanjutkan sesi yang masih terbuka', description: error.message, color: 'info', icon: 'i-lucide-info' })
    } else {
      toast.add({ title: 'Shift gagal dimulai', description: error.message, color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    starting.value = false
  }
}

async function finishShift() {
  finishing.value = true
  try {
    await shiftSessionsApi.finish(session.value.id)
    toast.add({ title: 'Shift diakhiri', color: 'success', icon: 'i-lucide-check' })
    session.value = null
  } catch (error) {
    // Sesi sudah ditutup di tempat lain: anggap selesai juga di halaman ini
    if (error.code === 'SESSION_CLOSED') session.value = null
    toast.add({ title: 'Shift gagal diakhiri', description: error.message, color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    finishing.value = false
  }
}

// ---------------------------------------------------------------------------
// 2. Antrean event (Socket.IO /production)
// ---------------------------------------------------------------------------

const {
  push,
  flush,
  clearRejected,
  pendingCount,
  connected,
  isFlushing,
  lastError,
  rejected,
  socketError,
  connect,
  disconnect
} = useEventQueue({
  shiftSessionId: computed(() => session.value?.id ?? null),
  onAck(event, res) {
    if (event === 'shoot') output.value = res.output
    if (event === 'state') machineState.value = { state: res.state, since: res.since }
  },
  onReject(event, error) {
    // Ack { ok: false }: event dibuang dari antrean dan tidak dikirim ulang
    toast.add({ title: `Event ${event} ditolak (${error.code})`, description: error.message, color: 'error', icon: 'i-lucide-circle-alert' })
  }
})

function shoot() {
  push('shoot')
}

function abnormalityStart() {
  push('state', { event: 'ABNORMALITY_START', abnormalityId: selectedAbnormalityId.value })
}

function abnormalityEnd() {
  push('state', { event: 'ABNORMALITY_END' })
}

// ---------------------------------------------------------------------------
// 3. Bukti di server tiruan (/__mock/cycles, di luar kontrak BE)
// ---------------------------------------------------------------------------

const storedCycles = ref(null)
const checking = ref(false)

async function checkServer() {
  if (!session.value) return
  checking.value = true
  try {
    storedCycles.value = await shiftSessionsApi.mockCycles(session.value.id)
  } catch {
    storedCycles.value = null
  } finally {
    checking.value = false
  }
}

// Periksa ulang setiap kali antrean habis terkirim
watch([pendingCount, isFlushing], ([count, flushing]) => {
  if (count === 0 && !flushing && connected.value) checkServer()
})

// Periksa juga setiap kali sesi berganti (termasuk saat halaman dibuka)
watch(() => session.value?.id, checkServer, { immediate: true })

onMounted(loadOptions)
</script>

<template>
  <UDashboardPanel id="contoh-antrean">
    <template #header>
      <UDashboardNavbar title="Contoh: antrean event Playground">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <ConnectionBadge :connected="connected" :pending-count="session ? pendingCount : null" size="lg" />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <UAlert
        v-if="socketError || loadError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="(socketError ?? loadError).message"
      />

      <!-- Belum ada sesi: pilih work order lalu mulai shift -->
      <UPageCard
        v-if="!session"
        title="1. Mulai shift"
        description="Start shift lewat REST. Setelah itu event dikirim lewat Socket.IO /production."
        variant="subtle"
        class="max-w-2xl"
      >
        <div class="flex flex-wrap gap-3">
          <USelect
            v-model="selectedWorkOrderId"
            :items="workOrders"
            placeholder="Pilih work order"
            class="min-w-72 flex-1"
          />
          <UButton
            label="Mulai shift"
            icon="i-lucide-play"
            :loading="starting"
            :disabled="!selectedWorkOrderId"
            @click="startShift"
          />
        </div>
      </UPageCard>

      <div v-else class="grid gap-6 lg:grid-cols-2">
        <UPageCard
          :title="`Sesi #${session.id} · ${session.machineCode}`"
          :description="session.workOrderNumber"
          variant="subtle"
        >
          <div class="grid gap-3 sm:grid-cols-3">
            <UButton
              label="Shoot"
              icon="i-lucide-circle-play"
              size="xl"
              class="min-h-16 justify-center"
              @click="shoot"
            />
            <UButton
              label="Abnormality mulai"
              icon="i-lucide-triangle-alert"
              color="warning"
              size="xl"
              class="min-h-16 justify-center"
              :disabled="!selectedAbnormalityId"
              @click="abnormalityStart"
            />
            <UButton
              label="Abnormality selesai"
              icon="i-lucide-circle-check"
              color="neutral"
              size="xl"
              class="min-h-16 justify-center"
              @click="abnormalityEnd"
            />
          </div>

          <UFormField label="Jenis abnormality">
            <USelect v-model="selectedAbnormalityId" :items="abnormalities" class="w-full sm:w-64" />
          </UFormField>

          <dl class="grid grid-cols-2 gap-4">
            <div>
              <dt class="text-sm text-muted">
                Output (dari ack)
              </dt>
              <dd class="text-5xl font-semibold tabular-nums text-highlighted">
                {{ formatNumber(output) }}
              </dd>
            </div>
            <div>
              <dt class="text-sm text-muted">
                Keadaan mesin (dari ack)
              </dt>
              <dd class="flex flex-wrap items-center gap-2 pt-2">
                <StatusBadge v-if="machineState" :state="machineState.state" size="xl" />
                <span v-if="machineState" class="text-sm text-muted">sejak {{ formatWib(machineState.since, 'HH:mm:ss') }}</span>
                <span v-else class="text-muted">-</span>
              </dd>
            </div>
          </dl>

          <UButton
            label="Akhiri shift"
            icon="i-lucide-square"
            color="error"
            variant="outline"
            :loading="finishing"
            :disabled="pendingCount > 0"
            class="self-start"
            @click="finishShift"
          />
          <p v-if="pendingCount > 0" class="text-sm text-muted">
            Shift baru bisa diakhiri setelah antrean kosong.
          </p>
        </UPageCard>

        <UPageCard title="Debug" description="Untuk menguji antrean saat koneksi putus" variant="subtle">
          <div class="flex flex-wrap gap-2">
            <UButton
              v-if="connected"
              label="Putuskan koneksi"
              icon="i-lucide-unplug"
              color="neutral"
              variant="outline"
              @click="disconnect"
            />
            <UButton
              v-else
              label="Sambungkan"
              icon="i-lucide-plug"
              color="neutral"
              variant="outline"
              @click="connect"
            />
            <UButton
              label="Kirim antrean sekarang"
              icon="i-lucide-send"
              color="neutral"
              variant="outline"
              :disabled="pendingCount === 0 || !connected"
              :loading="isFlushing"
              @click="flush"
            />
          </div>

          <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt class="text-muted">
              Antrean di localStorage
            </dt>
            <dd class="tabular-nums">
              {{ pendingCount }}
            </dd>
            <dt class="text-muted">
              Shoot tersimpan di server tiruan
            </dt>
            <dd class="flex items-center gap-2 tabular-nums">
              {{ formatNumber(storedCycles) }}
              <UButton
                icon="i-lucide-refresh-cw"
                size="xs"
                color="neutral"
                variant="ghost"
                aria-label="Periksa ulang"
                :loading="checking"
                @click="checkServer"
              />
            </dd>
          </dl>

          <UAlert
            v-if="lastError"
            color="warning"
            variant="subtle"
            icon="i-lucide-clock"
            title="Pengiriman tertunda, akan dicoba lagi"
            :description="lastError.message"
          />

          <div v-if="rejected.length > 0" class="space-y-2">
            <div class="flex items-center justify-between">
              <p class="text-sm font-medium text-highlighted">
                Ditolak server ({{ rejected.length }})
              </p>
              <UButton
                label="Bersihkan"
                size="xs"
                color="neutral"
                variant="ghost"
                @click="clearRejected"
              />
            </div>
            <ul class="divide-y divide-default text-sm">
              <li v-for="item in rejected" :key="item.payload.messageId" class="py-1.5">
                <span class="font-medium">{{ item.payload.event ?? item.event }}</span>
                <span class="text-muted"> · {{ item.error.code }}: {{ item.error.message }}</span>
              </li>
            </ul>
          </div>
        </UPageCard>
      </div>
    </template>
  </UDashboardPanel>
</template>
