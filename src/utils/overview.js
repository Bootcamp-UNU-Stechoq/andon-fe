/*
 * Olahan daftar mesin dari GET /andon/overview: mengganti baris,
 * mengelompokkan, dan mengurutkan. KPI tetap dari BE, tidak ada yang
 * dihitung di sini. Semua fungsi murni agar mudah diuji.
 */

/** Ganti satu baris (kunci: machine.id). Mesin yang belum ada di daftar ditambahkan. */
export function replaceRow(rows, row) {
  const known = rows.some(item => item.machine.id === row.machine.id)
  return known ? rows.map(item => (item.machine.id === row.machine.id ? row : item)) : [...rows, row]
}

/** [{ line: 'Line A', rows: [...] }], urut nama lini lalu kode mesin. */
export function groupByLine(rows) {
  const groups = new Map()
  for (const row of [...rows].sort((a, b) => a.machine.code.localeCompare(b.machine.code, 'id', { numeric: true }))) {
    const line = row.machine.line || 'Tanpa lini'
    if (!groups.has(line)) groups.set(line, [])
    groups.get(line).push(row)
  }
  return [...groups].map(([line, items]) => ({ line, rows: items }))
    .sort((a, b) => a.line.localeCompare(b.line, 'id', { numeric: true }))
}

/** Jumlah mesin per keadaan: { RUNNING: 2, STOP: 1 } */
export function countByState(rows) {
  const counts = {}
  for (const row of rows) counts[row.state] = (counts[row.state] ?? 0) + 1
  return counts
}

/**
 * Mesin yang perlu ditindak, paling mendesak di atas:
 *   stop      abnormality sedang berlangsung (yang terlama lebih dulu)
 *   overdue   shift melewati jam selesai tetapi belum diakhiri
 *   offline   shift berjalan, tetapi Playground tidak tersambung
 * Satu mesin hanya muncul sekali, dengan alasan paling mendesak.
 */
export function needsAttention(rows) {
  const RANK = { stop: 0, overdue: 1, offline: 2 }
  const reasonOf = (row) => {
    if (row.state === 'STOP') return 'stop'
    if (row.session?.overdue) return 'overdue'
    if (row.session && !row.isConnected) return 'offline'
    return null
  }
  return rows
    .map(row => ({ row, reason: reasonOf(row) }))
    .filter(item => item.reason)
    .sort((a, b) => RANK[a.reason] - RANK[b.reason] || Date.parse(a.row.since ?? 0) - Date.parse(b.row.since ?? 0))
}
