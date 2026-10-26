import client, { unwrap, unwrapList } from './client'

// Semua pemanggilan API untuk entitas mesin, disalin dari pola api/shifts.js.
//
// Bila bentuk data BE berbeda dari docs/KONTRAK-API.md, ubah fungsi di sini
// saja; halaman tidak perlu ikut diubah.

const RESOURCE = '/machines'

// Hanya field yang dikenal yang dikirim ke server
function toPayload(machine) {
  return {
    code: machine.code,
    name: machine.name,
    line: machine.line,
    isActive: machine.isActive
  }
}

/**
 * Daftar mesin dengan paginasi.
 * params: { search, active ('true'/'false'), page, limit }, nama sama dengan BE
 * @returns {Promise<{ rows: object[], meta: { page: number, limit: number, total: number } }>}
 */
export async function list(params) {
  return unwrapList(await client.get(RESOURCE, { params }))
}

export async function get(id) {
  return unwrap(await client.get(`${RESOURCE}/${id}`))
}

export async function create(machine) {
  return unwrap(await client.post(RESOURCE, toPayload(machine)))
}

export async function update(id, machine) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, toPayload(machine)))
}

// Mesin yang sudah dipakai work order tidak dihapus, cukup dinonaktifkan
export async function setActive(id, isActive) {
  return unwrap(await client.patch(`${RESOURCE}/${id}`, { isActive }))
}
