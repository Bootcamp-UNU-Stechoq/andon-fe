import { describe, expect, it } from 'vitest'
import { formatDuration, formatMinutes, formatNumber, formatPcs, formatPercent, formatPoints } from '../src/utils/format'
import { toSheetRows } from '../src/utils/export'

describe('format', () => {
  it('formatNumber memakai pemisah ribuan id-ID', () => {
    expect(formatNumber(1234567)).toBe('1.234.567')
    expect(formatNumber(12.345, { digits: 2 })).toBe('12,35')
  })

  it('formatPercent menerima pecahan dari BE, satu desimal', () => {
    expect(formatPercent(0.981)).toBe('98,1%')
    expect(formatPercent(0.8534)).toBe('85,3%')
    expect(formatPercent(1)).toBe('100,0%')
  })

  it('formatDuration ke HH:mm:ss', () => {
    expect(formatDuration(3725)).toBe('01:02:05')
    expect(formatDuration(90000)).toBe('25:00:00')
  })

  it('formatPcs', () => {
    expect(formatPcs(1200)).toBe('1.200 pcs')
  })

  it('formatMinutes', () => {
    expect(formatMinutes(480)).toBe('8 jam')
    expect(formatMinutes(450)).toBe('7 jam 30 menit')
    expect(formatMinutes(45)).toBe('45 menit')
    expect(formatMinutes(0)).toBe('0 menit')
  })

  it('nilai kosong menjadi -, tetapi 0 tetap tampil', () => {
    for (const fn of [formatNumber, formatPercent, formatDuration, formatPcs, formatMinutes]) {
      expect(fn(null)).toBe('-')
      expect(fn(undefined)).toBe('-')
    }
    expect(formatNumber(0)).toBe('0')
    expect(formatPercent(0)).toBe('0,0%')
    expect(formatDuration(0)).toBe('00:00:00')
    expect(formatPcs(0)).toBe('0 pcs')
  })

  it('data bertanda insufficientData menjadi -, walaupun nilainya ada', () => {
    expect(formatPercent(0, { insufficientData: true })).toBe('-')
    expect(formatNumber(12, { insufficientData: true })).toBe('-')
    expect(formatDuration(60, { insufficientData: true })).toBe('-')
    expect(formatPcs(5, { insufficientData: true })).toBe('-')
    expect(formatPercent(0.5, { insufficientData: false })).toBe('50,0%')
  })
})

describe('toSheetRows', () => {
  it('menyusun baris sesuai label kolom dan formatter', () => {
    const rows = [{ code: 'MC-01', output: 0 }]
    const columns = [
      { key: 'code', label: 'Kode' },
      { key: 'output', label: 'Output', format: value => value ?? '-' }
    ]
    expect(toSheetRows(rows, columns)).toEqual([{ Kode: 'MC-01', Output: 0 }])
  })
})

describe('formatPoints', () => {
  it('selisih rasio ditulis dalam poin, null tetap strip', () => {
    expect(formatPoints(0.031)).toBe('3,1 poin')
    expect(formatPoints(null)).toBe('-')
  })
})
