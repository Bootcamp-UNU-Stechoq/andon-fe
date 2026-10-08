import client, { unwrapList } from './client'

// Work order hanya dibaca di starter repo. Halaman work order (buat, setujui)
// dibangun tim; tambahkan fungsinya di berkas ini.

/**
 * Daftar work order. Untuk Operator, BE hanya mengirim WO mesin yang dipegangnya.
 * Contoh: await list({ status: 'APPROVED' })
 */
export async function list(params) {
  return unwrapList(await client.get('/work-orders', { params }))
}
