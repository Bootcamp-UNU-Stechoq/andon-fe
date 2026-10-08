import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

/*
 * Keadaan realtime layar Andon, dikelompokkan per kode mesin:
 *   machines['MC-01'] = { state, output, workOrder, ..., lastUpdatedAt, latencyMs }
 *
 *   ack andon:subscribe → setSnapshot: MENGGANTI seluruh keadaan mesin
 *   event andon:change  → applyChange: menerapkan satu perubahan sesuai `type`
 *
 * Semua nilai dari server bersifat mutlak (misalnya output = 431, bukan +1),
 * jadi perubahan yang tertinggal atau datang dua kali tidak merusak angka.
 * FE tidak menghitung KPI apa pun; nilai hanya disimpan lalu diformat.
 *
 * Fungsi murni fromSnapshot dan applyAndonChange diekspor agar bisa diuji
 * Vitest tanpa Pinia.
 */

/**
 * Pemetaan keadaan penuh dari BE ke bentuk yang dipakai halaman.
 * Bentuk keadaan penuh belum ditetapkan BE (lihat docs/KONTRAK-API.md):
 * bila berbeda, cukup fungsi ini yang diubah.
 */
export function fromSnapshot(snapshot) {
  return {
    machine: snapshot.machine,
    workOrder: snapshot.workOrder ?? null,
    state: snapshot.state?.state ?? 'IDLE',
    since: snapshot.state?.since ?? null,
    output: snapshot.output ?? 0,
    lastCtSec: snapshot.lastCtSec ?? null,
    abnormality: snapshot.abnormality ?? null,
    planningSegments: snapshot.planning?.segments ?? [],
    hourly: snapshot.hourly ?? [],
    downtimeSec: snapshot.downtimeSec ?? null,
    // Simulator Playground mesin ini tersambung ke server atau tidak
    isConnected: snapshot.isConnected ?? false,
    lastUpdatedAt: snapshot.serverTime ?? null,
    latencyMs: null
  }
}

/**
 * Menerapkan satu andon:change ke keadaan mesin dan mengembalikan objek BARU
 * (keadaan lama tidak diubah). Perubahan sebelum keadaan penuh diterima
 * diabaikan karena belum ada dasar untuk diterapkan.
 */
export function applyAndonChange(current, change) {
  if (!current) return current

  const next = { ...current, lastUpdatedAt: change.serverTime ?? current.lastUpdatedAt }

  switch (change.type) {
    case 'cycle':
      // Latensi = waktu server menyiarkan − waktu tombol Shoot ditekan.
      // Bukti target BE: layar berubah kurang dari 2 detik setelah Shoot.
      return {
        ...next,
        output: change.output,
        lastCtSec: change.lastCtSec,
        latencyMs: change.serverTime && change.occurredAt ? Date.parse(change.serverTime) - Date.parse(change.occurredAt) : null
      }
    case 'state':
      return {
        ...next,
        state: change.state,
        since: change.since,
        // Abnormality hanya berlaku saat mesin berhenti
        abnormality: change.state === 'STOP' ? current.abnormality : null
      }
    case 'hourly':
      return { ...next, hourly: change.rows, downtimeSec: change.downtimeSec ?? current.downtimeSec }
    case 'connection':
      return { ...next, isConnected: change.isConnected }
    default:
      // Jenis perubahan yang belum dikenal: abaikan, jangan merusak keadaan
      return current
  }
}

export const useMachineLiveStore = defineStore('machineLive', () => {
  /** @type {import('vue').Ref<Record<string, ReturnType<typeof fromSnapshot>>>} */
  const machines = ref({})
  // Socket layar ini ke /andon tersambung atau tidak (diisi halaman dari useSocket)
  const screenConnected = ref(false)

  // Dua penanda yang berbeda:
  //   isStale           layar terputus dari server, angka di layar mungkin basi
  //   simulatorOffline  layar tersambung, tetapi Playground mesin itu terputus
  // Lama tidak ada perubahan BUKAN tanda data basi: server hanya mengirim saat
  // ada perubahan, dan mesin bisa diam lama (misalnya istirahat).
  const isStale = computed(() => !screenConnected.value)

  function isSimulatorOffline(code) {
    return getMachine(code)?.isConnected === false
  }

  function setScreenConnected(value) {
    screenConnected.value = value
  }

  function getMachine(code) {
    return machines.value[code] ?? null
  }

  // Setiap perubahan membuat objek baru (tanpa mutasi), sehingga mudah
  // dilacak di Vue DevTools dan tidak ada data lama yang ikut berubah
  function setSnapshot(code, snapshot) {
    machines.value = { ...machines.value, [code]: fromSnapshot(snapshot) }
  }

  function applyChange(code, change) {
    const current = getMachine(code)
    const next = applyAndonChange(current, change)
    if (next !== current) machines.value = { ...machines.value, [code]: next }
  }

  /** Abnormality dari alert:line, supaya nama abnormality tampil di layar. */
  function setAbnormality(code, abnormality) {
    const current = getMachine(code)
    if (current) machines.value = { ...machines.value, [code]: { ...current, abnormality } }
  }

  return {
    machines,
    screenConnected,
    isStale,
    getMachine,
    isSimulatorOffline,
    setScreenConnected,
    setSnapshot,
    applyChange,
    setAbnormality
  }
})
