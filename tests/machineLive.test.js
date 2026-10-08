import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { applyAndonChange, fromSnapshot, useMachineLiveStore } from '../src/stores/machineLive'

// Keadaan penuh sesuai asumsi di docs/KONTRAK-API.md
const snapshot = {
  machine: { code: 'MC-01', name: 'Press 01' },
  workOrder: { number: 'PROD-20261201-0001', partNumber: 'P-001', partName: 'Cover A', plannedCtSec: 30, planQty: 800 },
  state: { state: 'RUNNING', since: '2026-12-01T00:00:00.000Z' },
  output: 431,
  lastCtSec: 31.2,
  abnormality: null,
  planning: { segments: [{ row: 'actual', start: '2026-12-01T00:00:00.000Z', end: '2026-12-01T01:00:00.000Z', kind: 'production' }] },
  hourly: [{ hourStart: '2026-12-01T00:00:00.000Z', actual: 110, plan: 120, ng: 2, setupSec: 0, abnormalitySec: 300 }],
  downtimeSec: 1500,
  isConnected: true,
  serverTime: '2026-12-01T03:35:10.000Z'
}

const change = (type, values) => ({ machineCode: 'MC-01', type, serverTime: '2026-12-01T03:40:00.000Z', ...values })

describe('fromSnapshot', () => {
  it('memetakan keadaan penuh ke bentuk yang dipakai halaman', () => {
    const live = fromSnapshot(snapshot)
    expect(live).toMatchObject({
      state: 'RUNNING',
      since: '2026-12-01T00:00:00.000Z',
      output: 431,
      lastCtSec: 31.2,
      downtimeSec: 1500,
      isConnected: true,
      lastUpdatedAt: '2026-12-01T03:35:10.000Z',
      latencyMs: null
    })
    expect(live.planningSegments).toHaveLength(1)
  })

  it('mesin tanpa sesi: nilai kosong tetap aman, output 0 tetap 0', () => {
    const live = fromSnapshot({ machine: { code: 'MC-02', name: 'Press 02' }, output: 0, serverTime: '2026-12-01T00:00:00.000Z' })
    expect(live).toMatchObject({ workOrder: null, state: 'IDLE', output: 0, hourly: [], planningSegments: [] })
  })
})

describe('applyAndonChange', () => {
  const base = fromSnapshot(snapshot)

  it('cycle: output mutlak, cycle time, dan latensi dari serverTime − occurredAt', () => {
    const next = applyAndonChange(base, change('cycle', { output: 432, lastCtSec: 29.8, occurredAt: '2026-12-01T03:39:59.250Z' }))
    expect(next).toMatchObject({ output: 432, lastCtSec: 29.8, latencyMs: 750, lastUpdatedAt: '2026-12-01T03:40:00.000Z' })
  })

  it('state: keadaan dan sejak kapan; abnormality dihapus saat mesin jalan lagi', () => {
    const stopped = { ...base, state: 'STOP', abnormality: { name: 'Material habis' } }
    const next = applyAndonChange(stopped, change('state', { state: 'RUNNING', since: '2026-12-01T03:39:00.000Z' }))
    expect(next).toMatchObject({ state: 'RUNNING', since: '2026-12-01T03:39:00.000Z', abnormality: null })
  })

  it('hourly: tabel per jam diganti utuh', () => {
    const rows = [{ hourStart: '2026-12-01T03:00:00.000Z', actual: 40, plan: 120, ng: 0, setupSec: 0, abnormalitySec: 0 }]
    expect(applyAndonChange(base, change('hourly', { rows, downtimeSec: 1600 }))).toMatchObject({ hourly: rows, downtimeSec: 1600 })
  })

  it('connection: simulator terputus', () => {
    expect(applyAndonChange(base, change('connection', { isConnected: false })).isConnected).toBe(false)
  })

  it('tidak mengubah keadaan lama (tanpa mutasi)', () => {
    applyAndonChange(base, change('cycle', { output: 999, lastCtSec: 30, occurredAt: '2026-12-01T03:39:59.000Z' }))
    expect(base.output).toBe(431)
  })

  it('perubahan sebelum keadaan penuh dan jenis yang tidak dikenal diabaikan', () => {
    expect(applyAndonChange(null, change('cycle', { output: 1 }))).toBe(null)
    expect(applyAndonChange(base, change('lain', { output: 1 }))).toBe(base)
  })
})

describe('store machineLive', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('setSnapshot mengganti seluruh keadaan, applyChange menerapkan perubahan', () => {
    const store = useMachineLiveStore()
    store.setSnapshot('MC-01', snapshot)
    store.applyChange('MC-01', change('cycle', { output: 500, lastCtSec: 30, occurredAt: '2026-12-01T03:39:59.000Z' }))
    expect(store.getMachine('MC-01').output).toBe(500)

    // Keadaan penuh baru (misalnya setelah reconnect) menggantikan semuanya
    store.setSnapshot('MC-01', { ...snapshot, output: 10 })
    expect(store.getMachine('MC-01')).toMatchObject({ output: 10, latencyMs: null })
  })

  it('isStale hanya dari koneksi layar, simulatorOffline dari isConnected', () => {
    const store = useMachineLiveStore()
    store.setSnapshot('MC-01', snapshot)

    store.setScreenConnected(true)
    expect(store.isStale).toBe(false)
    expect(store.isSimulatorOffline('MC-01')).toBe(false)

    store.applyChange('MC-01', change('connection', { isConnected: false }))
    expect(store.isStale).toBe(false)
    expect(store.isSimulatorOffline('MC-01')).toBe(true)

    store.setScreenConnected(false)
    expect(store.isStale).toBe(true)
  })

  it('mesin yang belum menerima keadaan penuh bernilai null', () => {
    const store = useMachineLiveStore()
    store.applyChange('MC-02', change('cycle', { output: 5 }))
    expect(store.getMachine('MC-02')).toBe(null)
  })
})
