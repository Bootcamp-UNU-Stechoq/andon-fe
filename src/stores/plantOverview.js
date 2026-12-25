import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as andonApi from '../api/andon'
import { ApiError, fromAck, normalizeError } from '../api/errors'
import { acquireSocket, getSocket, releaseSocket } from '../realtime/socket'
import { countByState, replaceRow } from '../utils/overview'

/*
 * Keadaan semua mesin untuk Beranda dan papan Andon (P12).
 *
 *   start() → GET /andon/overview (tampil cepat, error jelas)
 *           → socket overview:subscribe, ack berisi keadaan penuh
 *   overview:change → satu baris utuh menggantikan baris mesin itu
 *
 * Dipakai beberapa halaman sekaligus, jadi start/stop dihitung: langganan
 * baru dilepas saat pemakai terakhir pergi. Pakai lewat usePlantOverview().
 */
export const usePlantOverviewStore = defineStore('plantOverview', () => {
  const rows = ref([])
  const loaded = ref(false)
  const loading = ref(false)
  const connected = ref(false)
  const lastUpdatedAt = ref(null)
  /** @type {import('vue').Ref<ApiError | null>} */
  const error = ref(null)
  const counts = computed(() => countByState(rows.value))

  let users = 0
  const socket = getSocket('/andon')

  function apply(machines, serverTime) {
    rows.value = machines
    loaded.value = true
    error.value = null
    lastUpdatedAt.value = serverTime ?? new Date().toISOString()
  }

  async function load() {
    loading.value = true
    try {
      const machines = await andonApi.overview()
      if (users > 0) apply(machines)
    } catch (err) {
      // Data dari socket yang sudah tampil tidak diganti pesan error
      if (!loaded.value) error.value = normalizeError(err)
    } finally {
      loading.value = false
    }
  }

  async function subscribe() {
    try {
      const res = await socket.timeout(5000).emitWithAck('overview:subscribe')
      if (users === 0) return
      if (res.ok === false) {
        if (!loaded.value) error.value = fromAck(res)
        return
      }
      apply(res.machines, res.serverTime)
    } catch {
      // Ack tidak datang dalam 5 detik; event connect berikutnya berlangganan ulang
    }
  }

  // Room di server hilang saat koneksi putus: berlangganan ulang di setiap connect
  socket.on('connect', () => {
    connected.value = true
    if (users > 0) subscribe()
  })
  socket.on('disconnect', () => {
    connected.value = false
  })
  socket.on('connect_error', (err) => {
    if (users > 0 && err.message === 'FORBIDDEN') error.value = new ApiError({ code: 'FORBIDDEN' })
  })
  socket.on('overview:change', ({ serverTime, ...row }) => {
    if (users === 0 || !loaded.value) return
    rows.value = replaceRow(rows.value, row)
    lastUpdatedAt.value = serverTime ?? new Date().toISOString()
  })

  function start() {
    users++
    if (users > 1) return
    error.value = null
    load()
    acquireSocket('/andon')
    connected.value = socket.connected
    if (socket.connected) subscribe()
  }

  function stop() {
    users = Math.max(0, users - 1)
    if (users > 0) return
    if (socket.connected) socket.emit('overview:unsubscribe')
    releaseSocket('/andon')
    // Dikosongkan agar akun berikutnya di perangkat ini tidak melihat data basi
    rows.value = []
    loaded.value = false
  }

  return { rows, counts, loaded, loading, connected, lastUpdatedAt, error, load, start, stop }
})
