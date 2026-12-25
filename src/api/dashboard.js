import client from './client'

/**
 * Ringkasan Beranda (analytics:read): produksi hari ini termasuk shift yang
 * masih berjalan, jumlah WO per status, dan OEE 7 hari dari shift terkunci.
 * @returns {Promise<{ data: object, generatedAt: string }>}
 */
export async function fetchDashboard() {
  const { data } = await client.get('/dashboard')
  return { data: data.data, generatedAt: data.meta.generatedAt }
}
