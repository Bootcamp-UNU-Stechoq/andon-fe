import client, { unwrap, unwrapList } from './client'

// Semua pemanggilan API untuk entitas shift. Berkas ini adalah pola acuan:
// salin menjadi api/items.js, api/machines.js, dan seterusnya, lalu ganti
// RESOURCE dan toPayload sesuai field entitasnya.
//
// Bila bentuk data BE berbeda dari docs/KONTRAK-API.md, ubah fungsi di sini
// saja; halaman tidak perlu ikut diubah.

const RESOURCE = '/shifts'

// Hanya field yang dikenal yang dikirim ke server
function toPayload(shift) {
  return {
    name: shift.name,
    startTime: shift.startTime,
    endTime: shift.endTime,
    breakMinutes: shift.breakMinutes
  }
}

/**
 * Daftar shift dengan paginasi.
 * params: { search, active ('true'/'false'), page, limit }, nama sama dengan BE
 * @returns {Promise<{ rows: object[], meta: { page: number, limit: number, total: number } }>}
 */
export async function list(params) {
  return unwrapList(await client.get(RESOURCE, { params }))
}

export async function get(id) {
  return unwrap(await client.get(`${RESOURCE}/${id}`))
}

export async function create(shift) {
  return unwrap(await client.post(RESOURCE, toPayload(shift)))
}

export async function update(id, shift) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, toPayload(shift)))
}

// Shift yang sudah dipakai transaksi tidak dihapus, cukup dinonaktifkan
export async function setActive(id, isActive) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, { isActive }))
}
