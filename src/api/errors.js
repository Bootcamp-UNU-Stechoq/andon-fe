/*
 * Satu bentuk error untuk seluruh aplikasi, dari REST maupun ack socket:
 *
 *   ApiError { status, code, message, details, fieldErrors }
 *     status      kode HTTP; 0 bila server tidak dapat dihubungi atau berasal dari socket
 *     code        kode dari BE, misalnya 'VALIDATION_ERROR', 'SHIFT_NAME_TAKEN'
 *     message     pesan untuk pengguna, dalam bahasa Indonesia
 *     details     isi `details` dari BE apa adanya
 *     fieldErrors { namaField: 'pesan' } dari isu Zod bila code = VALIDATION_ERROR
 *
 * Halaman SELALU bercabang pada `code`, tidak pernah pada teks `message`,
 * karena teks pesan bisa berubah kapan saja tanpa dianggap mengubah kontrak.
 */

// Pesan cadangan bila BE tidak mengirim pesan
const DEFAULT_MESSAGES = {
  NETWORK_ERROR: 'Server tidak dapat dihubungi',
  TIMEOUT: 'Server terlalu lama merespons',
  UNAUTHENTICATED: 'Silakan masuk terlebih dahulu',
  TOKEN_INVALID: 'Sesi berakhir, silakan masuk lagi',
  FORBIDDEN: 'Anda tidak berhak melakukan aksi ini',
  NOT_FOUND: 'Data tidak ditemukan',
  VALIDATION_ERROR: 'Data tidak valid'
}

export class ApiError extends Error {
  constructor({ status = 0, code = 'UNKNOWN_ERROR', message, details = null }) {
    super(message ?? DEFAULT_MESSAGES[code] ?? 'Terjadi kesalahan, coba lagi')
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.fieldErrors = code === 'VALIDATION_ERROR' ? fieldErrorsFromDetails(details) : {}
  }
}

/**
 * Isu Zod dari BE → { namaField: 'pesan' }.
 * Contoh: [{ path: ['name'], message: 'Nama wajib diisi' }] → { name: 'Nama wajib diisi' }
 * Bila satu field punya beberapa isu, yang pertama yang dipakai.
 */
export function fieldErrorsFromDetails(details) {
  if (!Array.isArray(details)) return {}

  const result = {}
  for (const issue of details) {
    const field = issue?.path?.[0]
    if (field !== undefined && !(field in result)) result[field] = issue.message
  }
  return result
}

/** Error dari Axios → ApiError. */
export function normalizeError(error) {
  if (error instanceof ApiError) return error

  // Tidak ada respons = jaringan putus, server mati, atau CORS ditolak
  if (!error?.response) {
    const code = error?.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR'
    return new ApiError({ code })
  }

  const { status, data } = error.response
  const body = data?.error
  return new ApiError({
    status,
    code: body?.code ?? (status >= 500 ? 'SERVER_ERROR' : 'UNKNOWN_ERROR'),
    message: body?.message ?? (status >= 500 ? 'Terjadi kesalahan di server, coba lagi nanti' : undefined),
    details: body?.details ?? null
  })
}

/**
 * Ack socket yang gagal → ApiError, agar halaman menangani error REST dan
 * socket dengan cara yang sama.
 * Contoh: { ok: false, error: { code: 'INVALID_TRANSITION', message: '...' } }
 */
export function fromAck(res) {
  return new ApiError({
    code: res?.error?.code ?? 'UNKNOWN_ERROR',
    message: res?.error?.message,
    details: res?.error?.details ?? null
  })
}
