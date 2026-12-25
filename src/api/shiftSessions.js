import client, { unwrap, unwrapList } from './client'
import { toWorkOrder } from './workOrders'

// Sesi shift Operator Playground lewat REST. Shoot dan perubahan keadaan
// mesin TIDAK lewat sini, tetapi lewat Socket.IO /production
// (lihat pages/playground.vue dan composables/useEventQueue.js).
//
// Bentuk sesi dari BE:
//   { id, workOrderId, machineId, operatorId, startedAt, finishedAt,
//     state, stateSince, output, workOrder }

function toSession(row) {
  return { ...row, workOrder: row.workOrder ? toWorkOrder(row.workOrder) : null }
}

/**
 * Start shift untuk satu work order APPROVED. WO menjadi IN_PROGRESS dan
 * keadaan mesin RUNNING.
 * Gagal 409 MACHINE_BUSY (details.shiftSessionId = sesi yang masih terbuka)
 * atau 409 INVALID_TRANSITION bila WO belum disetujui.
 */
export async function start(workOrderId) {
  return toSession(unwrap(await client.post('/shift-sessions', { workOrderId })))
}

/** Finish shift: sesi ditutup, WO menjadi FINISHED. Gagal 409 SESSION_CLOSED. */
export async function finish(id) {
  return toSession(unwrap(await client.post(`/shift-sessions/${id}/finish`)))
}

export async function get(id) {
  return toSession(unwrap(await client.get(`/shift-sessions/${id}`)))
}

/** Sesi yang masih terbuka di mesin pengguna (dipakai P07 untuk melanjutkan sesi). */
export async function listOpen() {
  const { rows, meta } = unwrapList(await client.get('/shift-sessions', { params: { open: 'true' } }))
  return { rows: rows.map(toSession), meta }
}

/** Shift selesai yang dimulai pengguna ini, terbaru dulu (riwayat di halaman Operator, P12). */
export async function listMine({ page = 1, limit = 10 } = {}) {
  const { rows, meta } = unwrapList(await client.get('/shift-sessions', { params: { open: 'false', mine: 'true', page, limit } }))
  return { rows: rows.map(toSession), meta }
}

/** Lapor NG (P07). Gagal 422 NG_EXCEEDS_ACTUAL bila total NG melebihi output. */
export async function reportDefect(id, { defectId, qty, note }) {
  return unwrap(await client.post(`/shift-sessions/${id}/defects`, { defectId, qty, note }))
}

/**
 * HANYA ADA DI SERVER TIRUAN (di luar kontrak BE): Shoot yang tersimpan
 * untuk satu sesi, dipakai halaman /contoh/antrean untuk membuktikan
 * tidak ada data ganda. baseURL dikosongkan agar tidak memakai /api/v1;
 * /__mock ikut diteruskan proxy Vite.
 */
export async function mockCycles(shiftSessionId) {
  const response = await client.get('/__mock/cycles', { baseURL: '', params: { shiftSessionId } })
  return response.data.meta.total
}

/**
 * Akhiri paksa shift yang ditinggalkan operator (workorder:approve).
 * `finishedAt` (ISO UTC) boleh di masa lalu agar OEE tidak ikut menghitung
 * jam setelah pulang. Gagal: 400 REASON_REQUIRED, 422 INVALID_TIME
 * (details { earliest, latest }), 409 SESSION_CLOSED.
 */
export async function forceFinish(id, { reason, finishedAt }) {
  return toSession(unwrap(await client.post(`/shift-sessions/${id}/force-finish`, { reason, finishedAt })))
}
