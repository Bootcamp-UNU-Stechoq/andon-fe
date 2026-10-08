/*
 * Menampilkan error dari API di bawah field UForm yang bersangkutan.
 *
 *   400 VALIDATION_ERROR  isu Zod dari BE sudah dipetakan ke error.fieldErrors
 *                         ({ name: 'Nama wajib diisi' }) oleh api/errors.js
 *   409 dan kode lain     BE tidak menyebut field, jadi halaman memberi peta
 *                         kode → field, misalnya { SHIFT_NAME_TAKEN: 'name' }
 */

/**
 * ApiError → daftar error UForm [{ name, message }].
 * Mengembalikan [] bila error tidak bisa ditempelkan ke field mana pun.
 */
export function toFormErrors(error, codeToField = {}) {
  if (error?.code === 'VALIDATION_ERROR') {
    return Object.entries(error.fieldErrors ?? {}).map(([name, message]) => ({ name, message }))
  }
  const field = codeToField[error?.code]
  return field ? [{ name: field, message: error.message }] : []
}

/**
 * Memasang error API ke form lewat form.setErrors() milik UForm.
 * Mengembalikan false bila tidak ada field yang cocok, supaya halaman bisa
 * menampilkannya dengan cara lain (misalnya toast).
 *
 * Contoh:
 *   if (!setFormErrors(form.value, error, { SHIFT_NAME_TAKEN: 'name' })) {
 *     toast.add({ title: error.message, color: 'error' })
 *   }
 */
export function setFormErrors(form, error, codeToField = {}) {
  const errors = toFormErrors(error, codeToField)
  if (errors.length === 0) return false
  form?.setErrors(errors)
  return true
}
