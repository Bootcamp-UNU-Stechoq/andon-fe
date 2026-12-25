<script setup>
/*
 * Halaman awal Operator di layout kiosk: apa yang dikerjakan sekarang, apa
 * berikutnya, dan hasil shift sebelumnya. Produksinya sendiri di /playground.
 *
 * BE sudah menyaring shift dan work order ke mesin yang dipegang operator.
 * Data dibaca ulang tiap 30 detik dan saat tablet dibuka lagi, supaya WO yang
 * baru disetujui supervisor muncul tanpa memuat ulang halaman.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { normalizeError } from '../api/errors'
import * as shiftSessionsApi from '../api/shiftSessions'
import * as workOrdersApi from '../api/workOrders'
import { queuedCount } from '../composables/useEventQueue'
import { useAuthStore } from '../stores/auth'
import { todayWib } from '../utils/date'
import { groupByMachine } from '../utils/operatorBoard'
import LoadError from '../components/LoadError.vue'
import UserMenu from '../components/UserMenu.vue'
import OperatorMachineCard from '../components/operator/OperatorMachineCard.vue'
import OperatorShiftHistory from '../components/operator/OperatorShiftHistory.vue'

definePage({ meta: { title: 'Operator', layout: 'kiosk', back: false, permission: 'production:operate' } })

const REFRESH_MS = 30_000

const auth = useAuthStore()

const machines = ref([])
const pending = ref({}) // { [shiftSessionId]: jumlah event di tablet ini yang belum terkirim }
const loaded = ref(false)
const loading = ref(false)
const error = ref(null)

const running = computed(() => machines.value.filter(machine => machine.session).length)

async function load() {
  if (loading.value) return
  loading.value = true
  try {
    const [open, approved] = await Promise.all([
      shiftSessionsApi.listOpen(),
      workOrdersApi.list({ status: 'APPROVED', limit: 100 })
    ])
    machines.value = groupByMachine(open.rows, approved.rows, todayWib())
    pending.value = Object.fromEntries(open.rows.map(row => [row.id, queuedCount(row.id)]))
    loaded.value = true
    error.value = null
  } catch (err) {
    // Data lama tetap tampil; pesannya muncul di atasnya
    error.value = normalizeError(err)
  } finally {
    loading.value = false
  }
}

onMounted(load)
useIntervalFn(load, REFRESH_MS)
const visibility = useDocumentVisibility()
watch(visibility, value => value === 'visible' && load())
</script>

<template>
  <Teleport defer to="#kiosk-title">
    Halo, {{ auth.user?.name }}
  </Teleport>
  <Teleport defer to="#kiosk-status">
    <UserMenu collapsed size="xl" />
  </Teleport>

  <div class="mx-auto flex w-full max-w-6xl flex-col gap-8">
    <section class="flex flex-col gap-3" aria-labelledby="mesin-saya">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="mesin-saya" class="text-xl font-semibold text-highlighted">
          {{ running ? 'Lanjutkan pekerjaan' : 'Pilih pekerjaan' }}
        </h2>
        <UButton
          label="Muat ulang"
          icon="i-lucide-refresh-cw"
          size="xl"
          color="neutral"
          variant="ghost"
          :loading="loading"
          @click="load"
        />
      </div>

      <LoadError
        v-if="error"
        title="Data terbaru gagal dimuat"
        :error="error"
        :loading="loading"
        @retry="load"
      />

      <!-- Jaringan putus: shift yang tersimpan di tablet tetap bisa dilanjutkan di Playground -->
      <UButton
        v-if="error && !loaded"
        to="/playground"
        label="Buka Operator Playground"
        icon="i-lucide-hand"
        size="xl"
        block
        class="min-h-16 text-xl"
      />

      <div v-if="!loaded && !error" class="grid gap-4 lg:grid-cols-2" aria-busy="true">
        <USkeleton v-for="n in 2" :key="n" class="h-72" />
      </div>
      <UEmpty
        v-else-if="loaded && !machines.length"
        icon="i-lucide-clipboard-list"
        title="Belum ada work order untuk mesin Anda"
        description="Work order tampil di sini setelah disetujui supervisor."
        size="lg"
      />
      <div v-else class="grid items-start gap-4 lg:grid-cols-2">
        <OperatorMachineCard
          v-for="machine in machines"
          :key="machine.machineId"
          :machine="machine"
          :pending="machine.session ? pending[machine.session.id] : 0"
        />
      </div>
    </section>

    <OperatorShiftHistory />
  </div>
</template>
