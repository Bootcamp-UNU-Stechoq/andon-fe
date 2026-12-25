import client, { unwrap } from './client'

// Semua endpoint autentikasi. Bila bentuk respons BE berbeda dari
// docs/KONTRAK-API.md, sesuaikan di berkas ini saja.

/** @returns {Promise<{ token: string, user: { id: number, name: string, role: string } }>} */
export async function login(email, password) {
  return unwrap(await client.post('/auth/login', { email, password }))
}

/**
 * Pengguna yang sedang login.
 * @returns {Promise<{ id: number, name: string, role: string, email?: string, nik?: string, permissions?: string[] }>}
 */
export async function me() {
  return unwrap(await client.get('/auth/me'))
}

/** Cabut keluarga refresh token dan hapus cookie pada browser ini. */
export async function logout() {
  await client.post('/auth/logout')
}

/**
 * Ganti kata sandi sendiri. Semua sesi lain dicabut; browser ini mendapat
 * token baru. Gagal 400 VALIDATION_ERROR (field currentPassword/newPassword)
 * atau 429 TOO_MANY_ATTEMPTS.
 * @returns {Promise<{ accessToken: string }>}
 */
export async function changePassword({ currentPassword, newPassword }) {
  return unwrap(await client.post('/auth/change-password', { currentPassword, newPassword }))
}
