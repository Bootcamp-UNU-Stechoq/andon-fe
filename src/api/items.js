import client, { unwrap, unwrapList } from './client'

// Semua pemanggilan API untuk entitas item, disalin dari pola api/shifts.js.
//
// Bila bentuk data BE berbeda dari docs/KONTRAK-API.md, ubah fungsi di sini
// saja; halaman tidak perlu ikut diubah.

const RESOURCE = '/items'

// Hanya field yang dikenal yang dikirim ke server
function toPayload(item) {
  return {
    partNumber: item.partNumber,
    partName: item.partName,
    plannedCtSec: item.plannedCtSec,
    isActive: item.isActive
  }
}

/**
 * Daftar item dengan paginasi.
 * params: { search, active ('true'/'false'), page, limit }, nama sama dengan BE
 * @returns {Promise<{ rows: object[], meta: { page: number, limit: number, total: number } }>}
 */
export async function list(params) {
  return unwrapList(await client.get(RESOURCE, { params }))
}

export async function get(id) {
  return unwrap(await client.get(`${RESOURCE}/${id}`))
}

export async function create(item) {
  return unwrap(await client.post(RESOURCE, toPayload(item)))
}

export async function update(id, item) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, toPayload(item)))
}

// Item yang sudah dipakai transaksi tidak dihapus, cukup dinonaktifkan
export async function setActive(id, isActive) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, { isActive }))
}
