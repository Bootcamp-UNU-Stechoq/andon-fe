import client from './client'

// Laporan Production Analytics (Modul Ajar Backend P10).
// params: { from, to, machineIds, shiftIds, itemIds, groupBy }, nama sama dengan BE.
// Rentang tidak valid dijawab 400 INVALID_FILTER.

/**
 * @returns {Promise<{ summary: object, series: object[], meta: { filter: object, generatedAt: string } }>}
 */
export async function productivity(params) {
  const { data } = await client.get('/reports/productivity', { params })
  return { ...data.data, meta: data.meta }
}
