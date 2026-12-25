// Susunan halaman Operator: satu kartu per mesin, berisi shift yang berjalan
// dan work order yang siap. Fungsi murni, tanpa hitungan produksi.

/** 'today' | 'past' | 'future' terhadap tanggal produksi ('yyyy-MM-dd'). */
export function dueOf(productionDate, today) {
  if (productionDate === today) return 'today'
  return productionDate < today ? 'past' : 'future'
}

const RANK = { today: 0, past: 1, future: 2 }

/**
 * @param {object[]} sessions  shift terbuka (GET /shift-sessions?open=true)
 * @param {object[]} orders    work order APPROVED
 * @param {string} today       tanggal hari ini WIB
 * @returns {{ machineId: number, code: string, name: string, session: object | null, orders: object[] }[]}
 *   Mesin urut kode. WO urut: hari ini, yang terlewat (terbaru dulu), lalu
 *   yang akan datang (terdekat dulu).
 */
export function groupByMachine(sessions, orders, today) {
  const machines = new Map()
  const entry = (row) => {
    if (!machines.has(row.machineId)) {
      machines.set(row.machineId, { machineId: row.machineId, code: row.machineCode ?? '-', name: row.machineName ?? '', session: null, orders: [] })
    }
    return machines.get(row.machineId)
  }

  for (const session of sessions) {
    entry({ ...session.workOrder, machineId: session.machineId }).session = session
  }
  for (const order of orders) {
    entry(order).orders.push({ ...order, due: dueOf(order.productionDate, today) })
  }

  return [...machines.values()]
    .map(machine => ({
      ...machine,
      orders: machine.orders.toSorted((a, b) => RANK[a.due] - RANK[b.due]
        || (a.due === 'past' ? -1 : 1) * a.productionDate.localeCompare(b.productionDate)
        || a.number.localeCompare(b.number))
    }))
    .toSorted((a, b) => a.code.localeCompare(b.code))
}
