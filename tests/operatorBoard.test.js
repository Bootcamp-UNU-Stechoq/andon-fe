import { describe, expect, it } from 'vitest'
import { homePathFor } from '../src/config/home'
import { permissionsForRole } from '../src/config/permissions'
import { dueOf, groupByMachine } from '../src/utils/operatorBoard'

const TODAY = '2026-12-25'
const order = (id, machineId, productionDate) => ({ id, number: `WO-${id}`, machineId, machineCode: `MC-0${machineId}`, machineName: `Press 0${machineId}`, productionDate })

describe('groupByMachine', () => {
  it('satu kartu per mesin, urut kode, dengan shift yang berjalan', () => {
    const session = { id: 9, machineId: 1, workOrder: { machineCode: 'MC-01', machineName: 'Press 01' } }
    const result = groupByMachine([session], [order(1, 2, TODAY), order(2, 1, TODAY)], TODAY)
    expect(result.map(row => row.code)).toEqual(['MC-01', 'MC-02'])
    expect(result[0]).toMatchObject({ name: 'Press 01', session: { id: 9 }, orders: [{ id: 2 }] })
    expect(result[1].session).toBeNull()
  })

  it('WO hari ini dulu, lalu yang terlewat (terbaru dulu), lalu yang akan datang (terdekat dulu)', () => {
    const orders = [order(1, 1, '2026-12-30'), order(2, 1, '2026-12-20'), order(3, 1, TODAY), order(4, 1, '2026-12-24'), order(5, 1, '2026-12-26')]
    expect(groupByMachine([], orders, TODAY)[0].orders.map(row => row.id)).toEqual([3, 4, 2, 5, 1])
  })

  it('tanpa data: kosong; data asli tidak berubah', () => {
    expect(groupByMachine([], [], TODAY)).toEqual([])
    const orders = [order(1, 1, TODAY)]
    groupByMachine([], orders, TODAY)
    expect(orders[0]).not.toHaveProperty('due')
  })

  it('dueOf', () => {
    expect([TODAY, '2026-12-24', '2027-01-01'].map(date => dueOf(date, TODAY))).toEqual(['today', 'past', 'future'])
  })
})

describe('homePathFor', () => {
  const home = role => homePathFor(permission => permissionsForRole(role).includes(permission))

  it('halaman awal menurut izin', () => {
    expect(home('Operator')).toBe('/operator')
    expect(home('Display')).toBe('/andon')
    expect(home('Supervisor')).toBe('/')
    expect(home('Admin')).toBe('/')
    expect(home('Tidak dikenal')).toBe('/')
  })
})
