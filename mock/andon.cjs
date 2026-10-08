/*
 * Namespace Socket.IO /andon tiruan (Modul Ajar Backend P9).
 *
 *   klien → andon:subscribe 'MC-01'      ack { ok: true, data: <keadaan penuh> }
 *   server → andon:change                 { machineCode, type, ...nilai mutlak, serverTime }
 *            type cycle      { output, lastCtSec, occurredAt }
 *            type state      { state, since }
 *            type hourly     { rows, downtimeSec }      dikirim tiap 60 detik
 *            type connection { isConnected }            Playground tersambung atau tidak
 *   server → alert:line                   { machineCode, abnormality, since, serverTime } ke semua layar
 *
 * Bentuk keadaan penuh belum ditetapkan BE (tenggat 24 Nov). Yang dipakai di
 * sini adalah asumsi di docs/KONTRAK-API.md.
 */

const HOUR_MS = 3_600_000
const HOURLY_INTERVAL_MS = 60_000
const PLANNED_SHIFT_MS = 8 * HOUR_MS
const PLANNED_SETUP_MS = 30 * 60_000

// Keadaan mesin → jenis segmen pada grafik Planning
const SEGMENT_KIND = { RUNNING: 'production', STOP: 'abnormality', BREAK: 'break', SETUP: 'setup', IDLE: 'idle' }

module.exports = function setupAndon({ io, db, auth, connectedMachines }) {
  const nsp = io.of('/andon')

  const iso = time => new Date(time).toISOString()

  // -------------------------------------------------------------------------
  // Keadaan penuh satu mesin
  // -------------------------------------------------------------------------

  /** Riwayat keadaan sesi: [{ state, start, end }] dalam milidetik. */
  function timeline(session) {
    const events = db.get('stateEvents').filter({ shiftSessionId: session.id }).sortBy('occurredAt').value()
    const end = session.finishedAt ? Date.parse(session.finishedAt) : Date.now()
    const changes = [{ state: 'RUNNING', at: Date.parse(session.startedAt) }, ...events.map(event => ({ state: event.stateAfter, at: Date.parse(event.occurredAt) }))]
    return changes.map((change, index) => ({
      state: change.state,
      start: change.at,
      end: changes[index + 1]?.at ?? end
    }))
  }

  /** Lama (detik) keadaan tertentu di dalam rentang [from, to). */
  function secondsIn(segments, state, from, to) {
    return segments
      .filter(segment => segment.state === state)
      .reduce((sum, segment) => sum + Math.max(0, Math.min(segment.end, to) - Math.max(segment.start, from)), 0) / 1000
  }

  function planning(session, segments) {
    const start = Date.parse(session.startedAt)
    return {
      segments: [
        { row: 'monthly', start: iso(start), end: iso(start + PLANNED_SHIFT_MS), kind: 'production' },
        { row: 'daily', start: iso(start), end: iso(start + PLANNED_SETUP_MS), kind: 'setup' },
        { row: 'daily', start: iso(start + PLANNED_SETUP_MS), end: iso(start + PLANNED_SHIFT_MS), kind: 'production' },
        ...segments.map(segment => ({ row: 'actual', start: iso(segment.start), end: iso(segment.end), kind: SEGMENT_KIND[segment.state] }))
      ]
    }
  }

  function hourly(session, segments, item) {
    const cycles = db.get('cycles').filter({ shiftSessionId: session.id }).value()
    const defects = db.get('sessionDefects').filter({ shiftSessionId: session.id }).value()
    const end = session.finishedAt ? Date.parse(session.finishedAt) : Date.now()
    const rows = []

    for (let hourStart = Math.floor(Date.parse(session.startedAt) / HOUR_MS) * HOUR_MS; hourStart < end; hourStart += HOUR_MS) {
      const hourEnd = hourStart + HOUR_MS
      const inHour = time => Date.parse(time) >= hourStart && Date.parse(time) < hourEnd
      rows.push({
        hourStart: iso(hourStart),
        actual: cycles.filter(cycle => inHour(cycle.occurredAt)).length,
        plan: Math.floor(3600 / item.plannedCtSec),
        ng: defects.filter(defect => inHour(defect.createdAt)).reduce((sum, defect) => sum + defect.qty, 0),
        setupSec: Math.round(secondsIn(segments, 'SETUP', hourStart, hourEnd)),
        abnormalitySec: Math.round(secondsIn(segments, 'STOP', hourStart, hourEnd))
      })
    }
    return rows
  }

  function downtimeSec(segments) {
    return Math.round(secondsIn(segments, 'STOP', 0, Number.MAX_SAFE_INTEGER))
  }

  function snapshot(machine) {
    const session = db.get('shiftSessions').find({ machineId: machine.id, finishedAt: null }).value()
    const base = {
      machine: { code: machine.code, name: machine.name },
      isConnected: connectedMachines.has(machine.code),
      serverTime: new Date().toISOString()
    }

    if (!session) {
      const last = db.get('shiftSessions').filter({ machineId: machine.id }).maxBy('finishedAt').value()
      return {
        ...base,
        workOrder: null,
        state: { state: 'IDLE', since: last?.finishedAt ?? null },
        output: 0,
        lastCtSec: null,
        abnormality: null,
        planning: { segments: [] },
        hourly: [],
        downtimeSec: 0
      }
    }

    const workOrder = db.get('workOrders').find({ id: session.workOrderId }).value()
    const item = db.get('items').find({ id: workOrder.itemId }).value()
    const cycles = db.get('cycles').filter({ shiftSessionId: session.id }).sortBy('occurredAt').value()
    const [previous, last] = cycles.slice(-2)
    const segments = timeline(session)

    let abnormality = null
    if (session.state === 'STOP') {
      const start = db.get('stateEvents').filter({ shiftSessionId: session.id, event: 'ABNORMALITY_START' }).maxBy('occurredAt').value()
      const found = db.get('abnormalities').find({ id: start?.abnormalityId }).value()
      abnormality = found ? { id: found.id, code: found.code, name: found.name, since: start.occurredAt } : null
    }

    return {
      ...base,
      workOrder: {
        number: workOrder.number,
        partNumber: item.partNumber,
        partName: item.partName,
        plannedCtSec: item.plannedCtSec,
        planQty: workOrder.planQty
      },
      state: { state: session.state, since: session.stateSince },
      output: cycles.length,
      lastCtSec: previous && last ? Math.round((Date.parse(last.occurredAt) - Date.parse(previous.occurredAt)) / 100) / 10 : null,
      abnormality,
      planning: planning(session, segments),
      hourly: hourly(session, segments, item),
      downtimeSec: downtimeSec(segments)
    }
  }

  // -------------------------------------------------------------------------
  // Socket
  // -------------------------------------------------------------------------

  nsp.use((socket, next) => {
    try {
      socket.data.user = auth(socket.handshake.auth?.token)
    } catch {
      return next(new Error('UNAUTHENTICATED'))
    }
    if (!socket.data.user.permissions.includes('andon:read')) return next(new Error('FORBIDDEN'))
    next()
  })

  nsp.on('connection', (socket) => {
    // Room hilang saat koneksi putus, jadi layar mengirim subscribe setiap kali tersambung
    socket.on('andon:subscribe', (machineCode, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      const machine = db.get('machines').find({ code: machineCode }).value()
      if (!machine) return reply({ ok: false, error: { code: 'NOT_FOUND', message: `Mesin ${machineCode} tidak ditemukan` } })

      socket.join(`andon:${machine.code}`)
      reply({ ok: true, data: snapshot(machine) })
    })
  })

  function emitChange(machineCode, change) {
    nsp.to(`andon:${machineCode}`).emit('andon:change', { machineCode, ...change, serverTime: new Date().toISOString() })
  }

  // Tabel KPI per jam dikirim berkala ke mesin yang sedang ditonton
  setInterval(() => {
    for (const machine of db.get('machines').value()) {
      if (!nsp.adapter.rooms.get(`andon:${machine.code}`)?.size) continue
      const { hourly: rows, downtimeSec } = snapshot(machine)
      emitChange(machine.code, { type: 'hourly', rows, downtimeSec })
    }
  }, HOURLY_INTERVAL_MS)

  return {
    emitChange,
    alertLine: payload => nsp.emit('alert:line', { ...payload, serverTime: new Date().toISOString() })
  }
}
