import { describe, expect, it } from 'vitest'
import { ApiError, fieldErrorsFromDetails, fromAck, normalizeError } from '../src/api/errors'
import { toFormErrors } from '../src/utils/formErrors'

// Bentuk error Axios: { response: { status, data } } atau tanpa response
const axiosError = (status, body) => ({ response: { status, data: body } })

describe('normalizeError (REST)', () => {
  it('membaca { error: { code, message, details } } dari BE', () => {
    const error = normalizeError(axiosError(409, { error: { code: 'SHIFT_NAME_TAKEN', message: 'Nama shift sudah dipakai', details: null } }))
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'SHIFT_NAME_TAKEN', message: 'Nama shift sudah dipakai', fieldErrors: {} })
  })

  it('VALIDATION_ERROR: isu Zod dipetakan ke fieldErrors', () => {
    const details = [
      { path: ['name'], message: 'Nama wajib diisi' },
      { path: ['startTime'], message: 'Format jam harus HH:mm' },
      { path: ['name'], message: 'Isu kedua untuk name diabaikan' }
    ]
    const error = normalizeError(axiosError(400, { error: { code: 'VALIDATION_ERROR', message: 'Data tidak valid', details } }))
    expect(error.fieldErrors).toEqual({ name: 'Nama wajib diisi', startTime: 'Format jam harus HH:mm' })
    expect(error.details).toBe(details)
  })

  it('tanpa respons menjadi NETWORK_ERROR', () => {
    const error = normalizeError(new Error('Network Error'))
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR', message: 'Server tidak dapat dihubungi' })
  })

  it('timeout Axios menjadi TIMEOUT', () => {
    expect(normalizeError({ code: 'ECONNABORTED' }).code).toBe('TIMEOUT')
  })

  it('pesan cadangan bila BE tidak mengirim pesan', () => {
    expect(normalizeError(axiosError(403, { error: { code: 'FORBIDDEN' } })).message).toBe('Anda tidak berhak melakukan aksi ini')
    expect(normalizeError(axiosError(502, '<html>Bad Gateway</html>'))).toMatchObject({ status: 502, code: 'SERVER_ERROR' })
  })

  it('ApiError yang sudah dinormalkan dikembalikan apa adanya', () => {
    const error = new ApiError({ code: 'FORBIDDEN' })
    expect(normalizeError(error)).toBe(error)
  })
})

describe('fromAck (socket)', () => {
  it('ack gagal menjadi ApiError yang sama bentuknya dengan REST', () => {
    const error = fromAck({ ok: false, error: { code: 'INVALID_TRANSITION', message: 'Tidak bisa ABNORMALITY_END saat Berjalan' } })
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 0, code: 'INVALID_TRANSITION', message: 'Tidak bisa ABNORMALITY_END saat Berjalan' })
  })

  it('ack tanpa error tetap aman', () => {
    expect(fromAck(undefined).code).toBe('UNKNOWN_ERROR')
  })
})

describe('fieldErrorsFromDetails', () => {
  it('details bukan array menghasilkan objek kosong', () => {
    expect(fieldErrorsFromDetails(null)).toEqual({})
    expect(fieldErrorsFromDetails({ shiftSessionId: 1 })).toEqual({})
  })
})

describe('toFormErrors', () => {
  it('VALIDATION_ERROR ke daftar error UForm', () => {
    const error = new ApiError({ code: 'VALIDATION_ERROR', details: [{ path: ['name'], message: 'Wajib' }] })
    expect(toFormErrors(error)).toEqual([{ name: 'name', message: 'Wajib' }])
  })

  it('kode 409 dipetakan ke field lewat peta dari halaman', () => {
    const error = new ApiError({ status: 409, code: 'SHIFT_OVERLAP', message: 'Bentrok dengan shift Pagi' })
    expect(toFormErrors(error, { SHIFT_OVERLAP: 'startTime' })).toEqual([{ name: 'startTime', message: 'Bentrok dengan shift Pagi' }])
    expect(toFormErrors(error)).toEqual([])
  })
})
