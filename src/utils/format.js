// Semua fungsi di sini mengembalikan '-' bila nilainya kosong (null/undefined)
// atau bila data ditandai `insufficientData` oleh BE (misalnya rasio pada
// jam tanpa produksi), tetapi TETAP menampilkan 0. Karena itu pemeriksaannya
// memakai isEmpty(), bukan `!value`, sebab `!0` bernilai true dan 0 akan ikut hilang.
//
// Fungsi ini hanya memformat. KPI dan rasio dihitung BE, bukan di sini.

const EMPTY = '-'

function isEmpty(value, options) {
  return options?.insufficientData === true || value === null || value === undefined || Number.isNaN(value)
}

/**
 * 12345.6 → '12.346' (pemisah ribuan titik, gaya Indonesia).
 * formatNumber(31.25, { digits: 1 }) → '31,3'
 */
export function formatNumber(value, { digits = 0, insufficientData = false } = {}) {
  if (isEmpty(value, { insufficientData })) return EMPTY

  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value)
}

/**
 * Rasio dari BE berupa PECAHAN 0–1, bukan 0–100.
 * formatPercent(0.981) → '98,1%'
 * formatPercent(row.okRatio, { insufficientData: row.insufficientData }) → '-' bila datanya kurang
 */
export function formatPercent(ratio, { insufficientData = false } = {}) {
  if (isEmpty(ratio, { insufficientData })) return EMPTY

  return new Intl.NumberFormat('id-ID', {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  }).format(ratio)
}

/**
 * Selisih dua rasio dalam poin persentase, bukan persen: OEE 60% → 63% naik
 * 3 poin (kalau ditulis "naik 3%" bisa dibaca 61,8%).
 * formatPoints(0.031) → '3,1 poin'
 */
export function formatPoints(delta) {
  if (isEmpty(delta)) return EMPTY
  return `${formatNumber(delta * 100, { digits: 1 })} poin`
}

/** Detik ke 'HH:mm:ss'. 3725 → '01:02:05'. Jam boleh lebih dari 24. */
export function formatDuration(totalSeconds, { insufficientData = false } = {}) {
  if (isEmpty(totalSeconds, { insufficientData })) return EMPTY

  const seconds = Math.round(totalSeconds)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  const pad = number => String(number).padStart(2, '0')

  return `${pad(hours)}:${pad(minutes)}:${pad(rest)}`
}

/** 1200 → '1.200 pcs' */
export function formatPcs(value, { insufficientData = false } = {}) {
  if (isEmpty(value, { insufficientData })) return EMPTY

  return `${formatNumber(value)} pcs`
}

/** Menit ke teks singkat. 480 → '8 jam', 450 → '7 jam 30 menit', 45 → '45 menit' */
export function formatMinutes(totalMinutes) {
  if (isEmpty(totalMinutes)) return EMPTY

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes} menit`
  if (minutes === 0) return `${hours} jam`
  return `${hours} jam ${minutes} menit`
}
