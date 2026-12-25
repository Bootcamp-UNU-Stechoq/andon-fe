import { io } from 'socket.io-client'
import { handleExpiredSession, refreshSession } from '../api/client'
import { useAuthStore } from '../stores/auth'

/*
 * Satu koneksi Socket.IO per namespace ('/production', '/andon') untuk
 * seluruh aplikasi. Halaman tidak memanggil io() sendiri, tetapi memakai
 * composables/useSocket.js yang mengambil koneksi dari sini.
 *
 * Alamat server Socket.IO dari VITE_SOCKET_URL (hanya host, misalnya
 * https://be.contoh.id, tanpa /api). Bila kosong, socket memakai asal yang
 * sama dengan halaman: saat pnpm dev/preview diteruskan proxy Vite
 * (/socket.io, ws). Di Vercel wajib diisi karena rewrite Vercel tidak
 * meneruskan WebSocket.
 */
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? ''

const sockets = new Map() // namespace → socket
const users = new Map() // namespace → jumlah komponen yang sedang memakai

// Pesan connect_error dari middleware BE yang berarti token harus diganti
const SESSION_ENDED = ['UNAUTHENTICATED', 'TOKEN_INVALID', 'TOKEN_EXPIRED', 'USER_INACTIVE']

// Jeda sebelum menyambung lagi setelah diputus server (server mungkin sedang dimatikan)
const SERVER_DISCONNECT_DELAY_MS = 1000

function createSocket(namespace) {
  let connectionToken = null
  const socket = io(`${SOCKET_URL}${namespace}`, {
    // Bentuk fungsi: dibaca ulang setiap kali menyambung (termasuk reconnect),
    // sehingga selalu memakai token terbaru setelah login ulang
    auth: (callback) => {
      connectionToken = useAuthStore().token
      callback({ token: connectionToken })
    },
    // Baru tersambung saat ada halaman yang memakainya
    autoConnect: false
  })

  socket.on('connect_error', async (error) => {
    const expiredToken = connectionToken
    if (error.message === 'TOKEN_EXPIRED') {
      try {
        if (await refreshSession(expiredToken)) {
          if (users.get(namespace) > 0) socket.connect()
          return
        }
      } catch (refreshError) {
        if (!refreshError.response || refreshError.response.status >= 500) return
      }
    }
    if (SESSION_ENDED.includes(error.message) && useAuthStore().token === expiredToken) {
      handleExpiredSession()
    }
  })

  // Server memutus koneksi saat akun dinonaktifkan, perannya berubah, atau
  // kata sandinya diganti. Socket.IO tidak menyambung ulang sendiri untuk
  // alasan ini. Izin dibaca ulang dulu, sehingga menu dan halaman mengikuti
  // peran baru; bila akses memang hilang, 401 atau connect_error yang mengeluarkan.
  socket.on('disconnect', (reason) => {
    if (reason !== 'io server disconnect') return
    setTimeout(async () => {
      const auth = useAuthStore()
      if (!auth.isAuthenticated) return
      await auth.fetchMe().catch(() => {}) // 401 ditangani api/client.js
      if (auth.isAuthenticated && users.get(namespace) > 0 && !socket.connected) socket.connect()
    }, SERVER_DISCONNECT_DELAY_MS)
  })

  return socket
}

/** Koneksi untuk satu namespace; dibuat saat pertama kali diminta. */
export function getSocket(namespace) {
  if (!sockets.has(namespace)) sockets.set(namespace, createSocket(namespace))
  return sockets.get(namespace)
}

/** Menandai satu komponen mulai memakai namespace, lalu menyambung bila perlu. */
export function acquireSocket(namespace) {
  const socket = getSocket(namespace)
  users.set(namespace, (users.get(namespace) ?? 0) + 1)
  if (!socket.connected) socket.connect()
  return socket
}

/** Komponen terakhir yang memakai namespace selesai → koneksi ditutup. */
export function releaseSocket(namespace) {
  const count = (users.get(namespace) ?? 1) - 1
  users.set(namespace, count)
  if (count === 0) sockets.get(namespace)?.disconnect()
}

/** Dipanggil saat logout: koneksi lama membawa token pengguna sebelumnya. */
export function disconnectAll() {
  for (const socket of sockets.values()) socket.disconnect()
}
