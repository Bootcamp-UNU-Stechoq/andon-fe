import { onUnmounted, ref } from 'vue'
import { ApiError } from '../api/errors'
import { acquireSocket, releaseSocket } from '../realtime/socket'

/**
 * Status koneksi satu namespace Socket.IO untuk satu komponen.
 *
 * `onConnect` dipanggil SETIAP KALI tersambung, termasuk setelah koneksi
 * putus lalu pulih. Room di server hilang saat koneksi putus, jadi di sinilah
 * tempat mengirim ulang 'join' (Playground) atau 'andon:subscribe' (Andon).
 *
 * Contoh:
 *   const { socket, connected } = useSocket('/andon', {
 *     onConnect: socket => socket.emit('andon:subscribe', 'MC-01', ack => ...)
 *   })
 *
 * Listener event lain dipasang halaman dengan socket.on() dan WAJIB dilepas
 * dengan socket.off() di onUnmounted, karena socket dipakai bersama.
 */
export function useSocket(namespace, { onConnect } = {}) {
  const socket = acquireSocket(namespace)

  const connected = ref(socket.connected)
  /** @type {import('vue').Ref<Date | null>} */
  const lastConnectedAt = ref(null)
  // Koneksi ditolak server, misalnya FORBIDDEN (akun tidak punya izin)
  /** @type {import('vue').Ref<ApiError | null>} */
  const error = ref(null)

  function handleConnect() {
    connected.value = true
    lastConnectedAt.value = new Date()
    error.value = null
    onConnect?.(socket)
  }

  function handleDisconnect() {
    connected.value = false
  }

  function handleConnectError(err) {
    // Pesan connect_error dari middleware BE berisi kode error.
    // Kegagalan jaringan biasa (server mati) dicoba ulang otomatis oleh Socket.IO.
    if (err.message === 'FORBIDDEN') error.value = new ApiError({ code: 'FORBIDDEN' })
  }

  socket.on('connect', handleConnect)
  socket.on('disconnect', handleDisconnect)
  socket.on('connect_error', handleConnectError)

  // Socket sudah tersambung karena dipakai komponen lain: event 'connect'
  // tidak akan datang lagi, jadi jalankan onConnect sekarang
  if (socket.connected) handleConnect()

  // Lepas listener milik komponen ini saja. Socket baru diputus bila tidak
  // ada lagi komponen lain yang memakainya.
  onUnmounted(() => {
    socket.off('connect', handleConnect)
    socket.off('disconnect', handleDisconnect)
    socket.off('connect_error', handleConnectError)
    releaseSocket(namespace)
  })

  return {
    socket,
    connected,
    lastConnectedAt,
    error,
    // Untuk tombol debug: socket.disconnect() tidak disambung ulang otomatis
    disconnect: () => socket.disconnect(),
    connect: () => socket.connect()
  }
}
