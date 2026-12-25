import { describe, expect, it } from 'vitest'
import { isChunkError, mayReload } from '../src/router/recovery'

function memoryStorage() {
  const data = new Map()
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}

describe('pemulihan setelah deploy', () => {
  it('mengenali pesan gagal unduh dari Chrome, Firefox, dan Safari', () => {
    expect(isChunkError(new Error('Failed to fetch dynamically imported module: /assets/a.js'))).toBe(true)
    expect(isChunkError(new Error('error loading dynamically imported module: /assets/a.js'))).toBe(true)
    expect(isChunkError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isChunkError(new Error('Cannot read properties of null'))).toBe(false)
  })

  it('memuat ulang sekali, tidak berputar saat server mati', () => {
    const storage = memoryStorage()
    const now = 1_800_000_000_000
    expect(mayReload(storage, now)).toBe(true)
    expect(mayReload(storage, now + 5000)).toBe(false)
    expect(mayReload(storage, now + 31_000)).toBe(true)
  })
})
