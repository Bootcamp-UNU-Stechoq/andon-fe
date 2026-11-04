import client, { unwrap, unwrapList } from './client'

// Semua pemanggilan API untuk entitas setup produksi, disalin dari pola api/shifts.js.
//
// Bila bentuk data BE berbeda dari docs/KONTRAK-API.md, ubah fungsi di sini
// saja; halaman tidak perlu ikut diubah.

const RESOURCE = '/production-setups'

// Hanya field yang dikenal yang dikirim ke server
function toPayload(setup) {
  return {
    code: setup.code,
    name: setup.name,
    isActive: setup.isActive
  }
}

/**
 * Daftar setup produksi dengan paginasi.
 * params: { search, active ('true'/'false'), page, limit }, nama sama dengan BE
 * @returns {Promise<{ rows: object[], meta: { page: number, limit: number, total: number } }>}
 */
export async function list(params) {
  return unwrapList(await client.get(RESOURCE, { params }))
}

export async function get(id) {
  return unwrap(await client.get(`${RESOURCE}/${id}`))
}

export async function create(setup) {
  return unwrap(await client.post(RESOURCE, toPayload(setup)))
}

export async function update(id, setup) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, toPayload(setup)))
}

// Setup produksi yang sudah dipakai transaksi tidak dihapus, cukup dinonaktifkan
export async function setActive(id, isActive) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, { isActive }))
}
