import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as authApi from '../api/auth'
import { permissionsForRole } from '../config/permissions'
import { disconnectAll } from '../realtime/socket'

/*
 * Sesi pengguna, mengikuti Modul Ajar Backend P5: satu token JWT berumur
 * 8 jam, TANPA refresh token. Token habis = login ulang.
 *
 * Token disimpan di localStorage agar sesi bertahan saat halaman kiosk
 * (Playground, Andon) dimuat ulang. Risikonya: skrip jahat yang berhasil
 * berjalan di halaman (XSS) bisa membaca token ini. Mitigasinya:
 *   - jangan pernah memakai v-html dengan data dari pengguna atau API
 *     (interpolasi {{ }} biasa aman karena Vue meng-escape-nya)
 *   - jangan menaruh rahasia apa pun di bundel FE; semua yang ada di
 *     import.meta.env bisa dibaca siapa saja yang membuka aplikasi
 *   - umur token dibatasi BE (8 jam)
 *
 * Logout TIDAK menyentuh antrean Playground di localStorage, supaya event
 * yang belum terkirim tidak hilang saat token habis di tengah shift.
 */

const TOKEN_KEY = 'andon.token'

// Halaman awal setelah login, berbeda per peran
const HOME_BY_ROLE = {
  Operator: '/playground',
  Display: '/andon'
}

export const useAuthStore = defineStore('auth', () => {
  /** @type {import('vue').Ref<string | null>} */
  const token = ref(null)
  /** @type {import('vue').Ref<{ id: number, name: string, role: string } | null>} */
  const user = ref(null)
  /** @type {import('vue').Ref<string[]>} */
  const permissions = ref([])
  // Alasan logout terakhir ('expired' bila token habis), ditampilkan di halaman login
  /** @type {import('vue').Ref<string | null>} */
  const logoutReason = ref(null)
  // Error saat memulihkan sesi selain 401, misalnya server mati
  /** @type {import('vue').Ref<import('../api/errors').ApiError | null>} */
  const restoreError = ref(null)

  const isAuthenticated = computed(() => token.value !== null && user.value !== null)
  const role = computed(() => user.value?.role ?? null)
  const homePath = computed(() => HOME_BY_ROLE[role.value] ?? '/')

  /** Halaman dan tombol memeriksa izin, bukan nama peran. */
  function can(permission) {
    return permissions.value.includes(permission)
  }

  function setToken(value) {
    token.value = value
    if (value) localStorage.setItem(TOKEN_KEY, value)
    else localStorage.removeItem(TOKEN_KEY)
  }

  async function fetchMe() {
    const me = await authApi.me()
    user.value = { id: me.id, name: me.name, role: me.role }
    // `permissions` di /auth/me masih usulan ke BE; bila tidak ada, pakai
    // salinan tabel izin seeder di config/permissions.js
    permissions.value = me.permissions ?? permissionsForRole(me.role)
    return user.value
  }

  async function login(email, password) {
    const result = await authApi.login(email, password)
    setToken(result.token)
    logoutReason.value = null
    restoreError.value = null
    await fetchMe()
    return user.value
  }

  function logout(reason = null) {
    setToken(null)
    user.value = null
    permissions.value = []
    logoutReason.value = reason
    // Socket dibuka dengan token lama; tutup agar tidak tersambung atas nama pengguna lain
    disconnectAll()
  }

  /**
   * Dipanggil sekali di main.ts sebelum router dipasang: bila ada token
   * tersimpan, pastikan masih berlaku lewat GET /auth/me.
   */
  async function restore() {
    const saved = localStorage.getItem(TOKEN_KEY)
    if (!saved) return

    token.value = saved
    restoreError.value = null
    try {
      await fetchMe()
    } catch (error) {
      // 401 sudah ditangani interceptor di api/client.js (token dihapus).
      // Error lain (server mati) tidak menghapus token: pengguna diminta
      // mencoba lagi dari halaman login tanpa harus mengetik kata sandi.
      if (error.status !== 401) restoreError.value = error
    }
  }

  return {
    token,
    user,
    permissions,
    logoutReason,
    restoreError,
    isAuthenticated,
    role,
    homePath,
    can,
    login,
    fetchMe,
    logout,
    restore
  }
})
