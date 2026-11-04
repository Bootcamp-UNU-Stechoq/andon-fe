import client, { unwrapList } from './client'

// Pemanggilan API untuk entitas peran.
//
// Peran hanya dibaca: izin tiap peran ditentukan BE (seeder) dan FE
// memetakannya lewat nama peran (config/permissions.js), sehingga mengubah
// atau menambah peran dari FE justru membuat izinnya hilang.

const RESOURCE = '/roles'

/**
 * Daftar peran dengan paginasi.
 * params: { search, page, limit }, nama sama dengan BE
 * @returns {Promise<{ rows: object[], meta: { page: number, limit: number, total: number } }>}
 */
export async function list(params) {
  return unwrapList(await client.get(RESOURCE, { params }))
}
