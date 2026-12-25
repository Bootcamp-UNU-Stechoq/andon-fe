/*
 * Endpoint P12 tiruan (docs/KONTRAK-API.md bagian 12):
 *   POST /auth/change-password            ganti kata sandi sendiri
 *   GET  /andon/overview                  keadaan semua mesin
 *   GET  /dashboard                       ringkasan Beranda
 *   POST /shift-sessions/:id/force-finish akhiri paksa shift
 *   GET  /audit-logs                      riwayat perubahan masterdata
 *
 * Yang disederhanakan dibanding BE: tidak ada batas percobaan login (429), dan
 * sesi di perangkat lain tidak dicabut setelah ganti kata sandi.
 */
const { z } = require('zod')

const DAY_MS = 86_400_000
const WIB_MS = 7 * 3_600_000
const WO_STATUSES = ['DRAFT', 'WAITING_APPROVAL', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'FINISHED', 'CANCELLED']
const PLANNED = ['APPROVED', 'IN_PROGRESS', 'FINISHED']

const wibDate = time => new Date(time + WIB_MS).toISOString().slice(0, 10)
const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 10_000) / 10_000 : null)

const passwordSchema = z.object({
  currentPassword: z.string({ error: 'Kata sandi saat ini wajib diisi' }).min(1, 'Kata sandi saat ini wajib diisi'),
  newPassword: z.string({ error: 'Kata sandi baru wajib diisi' }).min(8, 'Kata sandi minimal 8 karakter').max(72, 'Kata sandi maksimal 72 karakter')
}).refine(body => body.currentPassword !== body.newPassword, { path: ['newPassword'], message: 'Kata sandi baru harus berbeda' })

module.exports = function setupP12({ api, db, andon, production, reports, requirePermission, validate, sendError, signToken, tokenTtl }) {
  db.defaults({ auditLogs: [] }).write()

  // -------------------------------------------------------------------------
  // Audit
  // -------------------------------------------------------------------------

  const IGNORED = ['id', 'password', 'createdAt', 'updatedAt']

  function record({ userId, action, entity, row, changes }) {
    db.get('auditLogs').push({
      id: (db.get('auditLogs').maxBy('id').value()?.id ?? 0) + 1,
      createdAt: new Date().toISOString(),
      userId,
      action,
      entity,
      entityId: row.id,
      entityLabel: String(row.code ?? row.partNumber ?? row.name ?? row.id),
      changes
    }).write()
  }

  /** Dipasang sebelum json-server: mencatat POST/PATCH masterdata yang berhasil. */
  function auditMiddleware(collections) {
    return (req, res, next) => {
      const [, entity, id] = req.path.split('/')
      const collection = collections[entity]
      if (!collection || !['POST', 'PATCH'].includes(req.method)) return next()
      const before = id ? { ...db.get(collection).find({ id: Number(id) }).value() } : {}
      const passwordSent = req.method === 'PATCH' && before.password !== undefined && req.body?.password !== before.password
      res.on('finish', () => {
        if (res.statusCode >= 300) return
        const row = id ? db.get(collection).find({ id: Number(id) }).value() : db.get(collection).maxBy('id').value()
        const changes = Object.keys({ ...before, ...row })
          .filter(field => !IGNORED.includes(field))
          .filter(field => JSON.stringify(before[field] ?? null) !== JSON.stringify(row[field] ?? null))
          .map(field => ({ field, from: before[field] ?? null, to: row[field] ?? null }))
        if (passwordSent) changes.push({ field: 'password', from: null, to: null })
        if (changes.length) record({ userId: req.user.id, action: id ? 'UPDATE' : 'CREATE', entity, row, changes })
      })
      next()
    }
  }

  api.get('/audit-logs', requirePermission('audit:read'), (req, res) => {
    const { entity, entityId, userId, from, to } = req.query
    const page = Math.max(Number(req.query.page) || 1, 1)
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100)
    const rows = db.get('auditLogs')
      .filter(row => !entity || row.entity === entity)
      .filter(row => !entityId || row.entityId === Number(entityId))
      .filter(row => !userId || row.userId === Number(userId))
      .filter(row => !from || wibDate(Date.parse(row.createdAt)) >= from)
      .filter(row => !to || wibDate(Date.parse(row.createdAt)) <= to)
      .orderBy(['id'], ['desc'])
      .value()
    res.json({
      data: rows.slice((page - 1) * limit, page * limit).map(({ userId: actorId, ...row }) => {
        const user = db.get('users').find({ id: actorId }).value()
        return { ...row, user: user ? { id: user.id, name: user.name } : null }
      }),
      meta: { page, limit, total: rows.length }
    })
  })

  // -------------------------------------------------------------------------
  // Kata sandi
  // -------------------------------------------------------------------------

  api.post('/auth/change-password', (req, res) => {
    const body = validate(passwordSchema, req.body, res)
    if (!body) return
    const user = db.get('users').find({ id: req.user.id }).value()
    if (user.password !== body.currentPassword) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Kata sandi saat ini salah', [{ path: ['currentPassword'], message: 'Kata sandi saat ini salah', code: 'custom' }])
    }
    db.get('users').find({ id: user.id }).assign({ password: body.newPassword }).write()
    record({ userId: user.id, action: 'UPDATE', entity: 'users', row: user, changes: [{ field: 'password', from: null, to: null }] })
    const token = signToken(user)
    res.json({ data: { token, accessToken: token, expiresIn: tokenTtl } })
  })

  // -------------------------------------------------------------------------
  // Papan mesin dan Beranda
  // -------------------------------------------------------------------------

  api.get('/andon/overview', requirePermission('andon:read'), (_req, res) => {
    res.json({ data: andon.overview() })
  })

  api.get('/dashboard', requirePermission('analytics:read'), (_req, res) => {
    const date = wibDate(Date.now())
    const from = wibDate(Date.now() - 6 * DAY_MS)
    const workOrders = db.get('workOrders').value()
    const todays = workOrders.filter(row => row.productionDate === date)
    const sessions = db.get('shiftSessions').filter(row => wibDate(Date.parse(row.startedAt)) === date).value()
    const ids = new Set(sessions.map(row => row.id))
    const actual = db.get('cycles').filter(row => ids.has(row.shiftSessionId)).size().value()
    const ng = db.get('sessionDefects').filter(row => ids.has(row.shiftSessionId)).sumBy('qty').value() ?? 0
    const plan = todays.filter(row => PLANNED.includes(row.status)).reduce((sum, row) => sum + row.planQty, 0)
    const totals = sessions.map(row => andon.stateTotals(row))
    const sumOf = state => Math.round(totals.reduce((sum, row) => sum + row[state], 0))
    const { summary, series } = reports.oeeReport({ from, to: date, machineIds: [], shiftIds: [], itemIds: [], groupBy: 'day' })

    res.json({
      data: {
        date,
        production: {
          actual,
          plan,
          ng,
          sessionCount: sessions.length,
          abnormalitySec: sumOf('STOP'),
          setupSec: sumOf('SETUP'),
          breakSec: sumOf('BREAK'),
          achievement: ratio(actual, plan),
          okRatio: ratio(actual - ng, actual)
        },
        workOrders: {
          today: Object.fromEntries(WO_STATUSES.map(status => [status, todays.filter(row => row.status === status).length])),
          waitingApproval: workOrders.filter(row => row.status === 'WAITING_APPROVAL').length
        },
        oee: { from, to: date, summary, series }
      },
      meta: { generatedAt: new Date().toISOString() }
    })
  })

  // -------------------------------------------------------------------------
  // Akhiri paksa shift
  // -------------------------------------------------------------------------

  api.post('/shift-sessions/:id/force-finish', requirePermission('workorder:approve'), (req, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
    if (!reason) return sendError(res, 400, 'REASON_REQUIRED', 'Alasan wajib diisi')
    const session = db.get('shiftSessions').find({ id: Number(req.params.id) }).value()
    if (!session) return sendError(res, 404, 'NOT_FOUND', 'Sesi shift tidak ditemukan')
    if (session.finishedAt) return sendError(res, 409, 'SESSION_CLOSED', 'Sesi shift sudah diakhiri')

    const now = Date.now()
    const at = req.body.finishedAt ? Date.parse(req.body.finishedAt) : now
    const earliest = andon.lastEventAt(session)
    if (Number.isNaN(at) || at > now || at < earliest) {
      return sendError(res, 422, 'INVALID_TIME', 'Waktu selesai harus di antara kejadian terakhir di mesin dan sekarang',
        { earliest: new Date(earliest).toISOString(), latest: new Date(now).toISOString() })
    }
    res.json({ data: production.finishSession(session, { userId: req.user.id, at: new Date(at).toISOString(), action: 'FORCE_FINISH', reason }) })
  })

  return { auditMiddleware }
}
