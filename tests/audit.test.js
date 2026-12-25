import { describe, expect, it } from 'vitest'
import { AUDIT_ENTITIES, auditFieldLabel, auditValue } from '../src/config/audit'

describe('teks riwayat perubahan', () => {
  it('semua entitas BE punya nama', () => {
    expect(Object.keys(AUDIT_ENTITIES).sort()).toEqual(
      ['abnormalities', 'defects', 'items', 'machines', 'production-setups', 'roles', 'shifts', 'users']
    )
  })

  it('label field sama dengan form masterdata; field tak dikenal apa adanya', () => {
    expect(auditFieldLabel('items', 'partName')).toBe('Nama item')
    expect(auditFieldLabel('shifts', 'breakMinutes')).toBe('Istirahat (menit)')
    expect(auditFieldLabel('items', 'kolomBaru')).toBe('kolomBaru')
  })

  it('id menjadi nama, enum menjadi label, kosong menjadi strip', () => {
    const names = { roleId: new Map([[2, 'Supervisor']]), machineIds: new Map([[1, 'MC-01']]) }
    expect(auditValue('users', 'roleId', 2, names)).toBe('Supervisor')
    expect(auditValue('users', 'machineIds', [1, 7], names)).toBe('MC-01, #7')
    expect(auditValue('users', 'machineIds', [], names)).toBe('-')
    expect(auditValue('abnormalities', 'causeGroup', 'MAN')).toBe('Manusia')
    expect(auditValue('shifts', 'isActive', false)).toBe('Nonaktif')
    expect(auditValue('shifts', 'breakMinutes', 0)).toBe('0')
    expect(auditValue('roles', 'description', null)).toBe('-')
  })

  it('kata sandi tidak pernah ditampilkan', () => {
    expect(auditValue('users', 'password', 'rahasia')).not.toContain('rahasia')
  })
})
