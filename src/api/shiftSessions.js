import client, { API_URL, unwrap } from './client'

// Sesi shift Operator Playground lewat REST. Shoot dan perubahan keadaan
// mesin TIDAK lewat sini, tetapi lewat Socket.IO /production
// (lihat composables/useEventQueue.js).

/**
 * Start shift untuk satu work order.
 * Gagal 409 MACHINE_BUSY bila mesin masih punya sesi terbuka.
 * @returns {Promise<{ id: number, workOrderId: number, machineId: number, startedAt: string }>}
 */
export async function start(workOrderId) {
  return unwrap(await client.post('/shift-sessions', { workOrderId }))
}

export async function finish(id) {
  return unwrap(await client.post(`/shift-sessions/${id}/finish`))
}

/** Lapor NG. Gagal 422 NG_EXCEEDS_ACTUAL bila total NG melebihi output. */
export async function reportDefect(id, { defectId, qty, note }) {
  return unwrap(await client.post(`/shift-sessions/${id}/defects`, { defectId, qty, note }))
}

/**
 * HANYA ADA DI SERVER TIRUAN (di luar kontrak BE): Shoot yang tersimpan
 * untuk satu sesi, dipakai halaman /contoh/antrean untuk membuktikan
 * tidak ada data ganda. Alamat absolut mengabaikan baseURL /api/v1.
 */
export async function mockCycles(shiftSessionId) {
  const response = await client.get(`${API_URL}/__mock/cycles`, { params: { shiftSessionId } })
  return response.data.meta.total
}
