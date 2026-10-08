import client, { unwrapList } from './client'

/**
 * Daftar pilihan untuk dropdown (mesin, shift, item, abnormality, ...).
 * Hanya membaca data aktif; CRUD tiap entitas tetap dibuat di api/<entitas>.js.
 *
 * Contoh: await listOptions('/machines', row => row.code)
 * @returns {Promise<{ label: string, value: number, row: object }[]>}
 */
export async function listOptions(resource, toLabel) {
  const { rows } = unwrapList(await client.get(resource, { params: { active: 'true', limit: 100 } }))
  return rows.map(row => ({ label: toLabel(row), value: row.id, row }))
}
