import client, { unwrap, unwrapList } from './client'

// Semua pemanggilan API untuk entitas pengguna, disalin dari pola api/shifts.js.
//
// Bila bentuk data BE berbeda dari docs/KONTRAK-API.md, ubah fungsi di sini
// saja; halaman tidak perlu ikut diubah.

const RESOURCE = '/users'

// Hanya field yang dikenal yang dikirim ke server. Kata sandi hanya dikirim
// bila diisi, sehingga mengubah pengguna tanpa mengisi kata sandi tidak
// menimpa kata sandi lama.
function toPayload(user) {
  const payload = {
    name: user.name,
    email: user.email.toLowerCase(),
    roleId: user.roleId,
    machineIds: user.machineIds ?? [],
    isActive: user.isActive
  }
  if (user.password) payload.password = user.password
  return payload
}

/**
 * Daftar pengguna dengan paginasi. Server tidak pernah mengirim `password`.
 * params: { search, active ('true'/'false'), page, limit }, nama sama dengan BE
 * @returns {Promise<{ rows: object[], meta: { page: number, limit: number, total: number } }>}
 */
export async function list(params) {
  return unwrapList(await client.get(RESOURCE, { params }))
}

export async function get(id) {
  return unwrap(await client.get(`${RESOURCE}/${id}`))
}

export async function create(user) {
  return unwrap(await client.post(RESOURCE, toPayload(user)))
}

export async function update(id, user) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, toPayload(user)))
}

// Pengguna tidak dihapus agar riwayat produksinya tetap terbaca, cukup dinonaktifkan
export async function setActive(id, isActive) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, { isActive }))
}
