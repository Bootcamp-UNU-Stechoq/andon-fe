import { describe, expect, it } from 'vitest'
import { countByState, groupByLine, needsAttention, replaceRow } from '../src/utils/overview'

const row = (id, extra = {}) => ({
  machine: { id, code: `MC-${id}`, name: `Press ${id}`, line: 'Line A' },
  isConnected: true,
  state: 'RUNNING',
  since: '2026-12-28T01:00:00Z',
  session: { id, overdue: false },
  ...extra
})

describe('replaceRow', () => {
  it('mengganti baris mesin yang sama tanpa mengubah array lama', () => {
    const rows = [row(1), row(2)]
    const next = replaceRow(rows, row(2, { state: 'STOP' }))
    expect(next.map(item => item.state)).toEqual(['RUNNING', 'STOP'])
    expect(rows[1].state).toBe('RUNNING')
  })

  it('mesin baru ditambahkan', () => {
    expect(replaceRow([row(1)], row(3))).toHaveLength(2)
  })
})

describe('groupByLine', () => {
  it('urut lini, lalu kode mesin menurut angka', () => {
    const lineB = { machine: { id: 9, code: 'MC-9', name: '', line: 'Line B' } }
    const groups = groupByLine([row(9, lineB), row(10), row(2)])
    expect(groups.map(group => [group.line, group.rows.map(item => item.machine.code)])).toEqual([
      ['Line A', ['MC-2', 'MC-10']],
      ['Line B', ['MC-9']]
    ])
  })
})

describe('countByState dan needsAttention', () => {
  const rows = [
    row(1),
    row(2, { isConnected: false }),
    row(3, { session: { id: 3, overdue: true } }),
    row(4, { state: 'STOP', since: '2026-12-28T02:00:00Z' }),
    row(5, { state: 'STOP', since: '2026-12-28T01:30:00Z', session: { id: 5, overdue: true } }),
    row(6, { state: 'IDLE', session: null, isConnected: false })
  ]

  it('menghitung per keadaan', () => {
    expect(countByState(rows)).toEqual({ RUNNING: 3, STOP: 2, IDLE: 1 })
  })

  it('berhenti paling lama dulu, satu mesin sekali, mesin tanpa shift tidak ikut', () => {
    expect(needsAttention(rows).map(item => [item.row.machine.id, item.reason])).toEqual([
      [5, 'stop'], [4, 'stop'], [3, 'overdue'], [2, 'offline']
    ])
  })
})
