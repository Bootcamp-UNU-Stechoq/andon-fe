import client, { unwrapList } from './client'

/**
 * Riwayat perubahan masterdata dan pengguna (audit:read), terbaru lebih dulu.
 * params: { entity, entityId, userId, from, to, page, limit }
 */
export async function list(params) {
  return unwrapList(await client.get('/audit-logs', { params }))
}
