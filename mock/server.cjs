/*
 * API tiruan sesuai kontrak Modul Ajar Backend (lihat docs/KONTRAK-API.md).
 *
 * Satu proses di port 3000, sama dengan BE, berisi:
 *   - REST di /api/v1: json-server 0.17.4 sebagai modul, ditambah login JWT,
 *     pemeriksaan izin, amplop { data, meta }, dan error { error: { code, message, details } }
 *   - Socket.IO namespace /production (mock/production.cjs) dan /andon (mock/andon.cjs)
 *
 * Variabel lingkungan (semuanya opsional):
 *   MOCK_PORT=3001       port API tiruan (bawaan 3000)
 *   MOCK_TOKEN_TTL=60     umur token dalam detik (bawaan 28800 = 8 jam)
 *   MOCK_DROP_ACK=0.2     20% ack /production sengaja tidak dikirim setelah data tersimpan
 *   MOCK_AUTO_SHOOT=1     simulator otomatis untuk MC-03
 *   MOCK_DELAY=0          jeda buatan setiap permintaan REST (bawaan 300 ms)
 *
 * Hanya untuk belajar: kata sandi disimpan apa adanya dan kunci token tertulis di kode.
 */
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const crypto = require('node:crypto')
const jsonServer = require('json-server')
const { Server } = require('socket.io')
const { z } = require('zod')
const setupProduction = require('./production.cjs')
const setupAndon = require('./andon.cjs')

const PORT = Number(process.env.MOCK_PORT ?? 3000)
const ALLOWED_ORIGIN = 'http://localhost:5173'
const TOKEN_TTL_S = Number(process.env.MOCK_TOKEN_TTL ?? 28800)
const DROP_ACK_RATE = Number(process.env.MOCK_DROP_ACK ?? 0)
const AUTO_SHOOT = process.env.MOCK_AUTO_SHOOT === '1'
const DELAY_MS = Number(process.env.MOCK_DELAY ?? 300)
const TOKEN_SECRET = 'rahasia-server-tiruan'

// db.json adalah data awal yang disimpan di Git. Perubahan ditulis ke
// salinannya, db.runtime.json (di-.gitignore), supaya data awal tetap bersih.
// Jalankan `pnpm mock:reset` untuk kembali ke data awal.
const SEED_FILE = path.join(__dirname, 'db.json')
const RUNTIME_FILE = path.join(__dirname, 'db.runtime.json')
if (!fs.existsSync(RUNTIME_FILE)) fs.copyFileSync(SEED_FILE, RUNTIME_FILE)

const router = jsonServer.router(RUNTIME_FILE)
const db = router.db
const rolesWithoutStatus = db.get('roles').value()
if (rolesWithoutStatus.some(role => typeof role.isActive !== 'boolean')) {
  db.set('roles', rolesWithoutStatus.map(role => ({
    ...role,
    isActive: role.isActive ?? true
  }))).write()
}

// ---------------------------------------------------------------------------
// Error dan respons
// ---------------------------------------------------------------------------

const MESSAGES = {
  UNAUTHENTICATED: 'Silakan masuk terlebih dahulu',
  TOKEN_INVALID: 'Sesi berakhir, silakan masuk lagi',
  FORBIDDEN: 'Anda tidak berhak melakukan aksi ini',
  NOT_FOUND: 'Data tidak ditemukan',
  VALIDATION_ERROR: 'Data tidak valid'
}

function sendError(res, status, code, message = MESSAGES[code], details = null) {
  res.status(status).json({ error: { code, message, details } })
}

// Isu Zod dikirim apa adanya di `details`, sama seperti BE
function zodDetails(error) {
  return error.issues.map(issue => ({ path: issue.path, message: issue.message, code: issue.code }))
}

function validate(schema, body, res) {
  const result = schema.safeParse(body ?? {})
  if (!result.success) {
    sendError(res, 400, 'VALIDATION_ERROR', MESSAGES.VALIDATION_ERROR, zodDetails(result.error))
    return null
  }
  return result.data
}

// ---------------------------------------------------------------------------
// Token (bentuk JWT HS256 sederhana)
// ---------------------------------------------------------------------------
// Token tidak disimpan di server, jadi tetap berlaku setelah mock dinyalakan
// ulang. Ini penting agar layar Andon bisa tersambung lagi tanpa login ulang.

const base64url = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const signature = data => crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url')

function signToken(user) {
  const now = Math.floor(Date.now() / 1000)
  const data = `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({ sub: user.id, iat: now, exp: now + TOKEN_TTL_S })}`
  return `${data}.${signature(data)}`
}

// Melempar Error dengan message = kode error, dipakai REST dan socket
function authenticate(token, { permissions }) {
  if (!token) throw new Error('UNAUTHENTICATED')

  const [header, payload, sig] = String(token).split('.')
  if (!sig || signature(`${header}.${payload}`) !== sig) throw new Error('TOKEN_INVALID')

  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString())
  if (claims.exp * 1000 < Date.now()) throw new Error('TOKEN_INVALID')

  const user = db.get('users').find({ id: claims.sub }).value()
  if (!user || !user.isActive) throw new Error('TOKEN_INVALID')

  const roleRecord = db.get('roles').find({ id: user.roleId }).value()
  if (!roleRecord || roleRecord.isActive === false) throw new Error('TOKEN_INVALID')
  const role = roleRecord.name
  return {
    id: user.id,
    name: user.name,
    role,
    machineIds: user.machineIds ?? [],
    permissions: permissions(role)
  }
}

// ---------------------------------------------------------------------------
// Shift
// ---------------------------------------------------------------------------

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const MINUTES_PER_DAY = 1440

function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function shiftDuration(startTime, endTime) {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime)
  return diff < 0 ? diff + MINUTES_PER_DAY : diff
}

const shiftSchema = z.object({
  name: z.string({ error: 'Nama shift wajib diisi' }).trim().min(1, 'Nama shift wajib diisi'),
  startTime: z.string({ error: 'Jam mulai wajib diisi' }).regex(TIME_PATTERN, 'Format jam harus HH:mm'),
  endTime: z.string({ error: 'Jam selesai wajib diisi' }).regex(TIME_PATTERN, 'Format jam harus HH:mm'),
  breakMinutes: z.number({ error: 'Istirahat wajib diisi' }).int('Harus bilangan bulat').min(0, 'Istirahat minimal 0 menit'),
  isActive: z.boolean().default(true)
}).superRefine((shift, ctx) => {
  if (shift.startTime === shift.endTime) {
    ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Jam selesai tidak boleh sama dengan jam mulai' })
  } else if (shift.breakMinutes >= shiftDuration(shift.startTime, shift.endTime)) {
    ctx.addIssue({ code: 'custom', path: ['breakMinutes'], message: 'Istirahat harus lebih singkat dari durasi shift' })
  }
})

// Jam shift berulang setiap hari, jadi rentangnya dibandingkan pada lingkaran
// 24 jam: shift 22:00–06:00 juga dibandingkan dengan hari sebelum dan sesudahnya
function shiftsOverlap(a, b) {
  const aStart = timeToMinutes(a.startTime)
  const aEnd = aStart + shiftDuration(a.startTime, a.endTime)
  const bStart = timeToMinutes(b.startTime)
  const bEnd = bStart + shiftDuration(b.startTime, b.endTime)
  return [-MINUTES_PER_DAY, 0, MINUTES_PER_DAY].some(offset => aStart < bEnd + offset && bStart + offset < aEnd)
}

// Aturan yang butuh data lain dijawab 409 dengan kode khusus
function shiftConflict(shift, selfId) {
  const others = db.get('shifts').filter(other => other.id !== selfId).value()

  if (others.some(other => other.name.trim().toLowerCase() === shift.name.toLowerCase())) {
    return { code: 'SHIFT_NAME_TAKEN', message: `Nama shift "${shift.name}" sudah dipakai` }
  }
  // Shift nonaktif tidak dianggap bentrok
  const clash = shift.isActive && others.find(other => other.isActive && shiftsOverlap(shift, other))
  if (clash) {
    return {
      code: 'SHIFT_OVERLAP',
      message: `Jam shift bertumpang tindih dengan shift ${clash.name} (${clash.startTime}–${clash.endTime})`
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Laporan tiruan
// ---------------------------------------------------------------------------

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MAX_RANGE_DAYS = 92

function parseIds(value) {
  if (value === undefined || value === '') return []
  return String(value).split(',').map(Number)
}

function parseReportFilter(query) {
  const { from, to, groupBy = 'day' } = query
  if (!DATE_PATTERN.test(from ?? '') || !DATE_PATTERN.test(to ?? '')) {
    return { error: 'Parameter from dan to wajib berformat YYYY-MM-DD' }
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
  if (Number.isNaN(days) || days < 1) return { error: 'Tanggal akhir tidak boleh sebelum tanggal awal' }
  if (days > MAX_RANGE_DAYS) return { error: `Rentang tanggal maksimal ${MAX_RANGE_DAYS} hari` }
  if (!['day', 'shift'].includes(groupBy)) return { error: 'groupBy harus day atau shift' }

  const filter = {
    from,
    to,
    machineIds: parseIds(query.machineIds),
    shiftIds: parseIds(query.shiftIds),
    itemIds: parseIds(query.itemIds),
    groupBy
  }
  if ([...filter.machineIds, ...filter.shiftIds, ...filter.itemIds].some(id => !Number.isInteger(id))) {
    return { error: 'ID pada machineIds, shiftIds, dan itemIds harus angka dipisah koma' }
  }
  return { filter }
}

// Angka acak yang selalu sama untuk masukan yang sama, agar laporan stabil
function seeded(text) {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) % 100_003
  return hash
}

function productivityRow(key, scale) {
  const seed = seeded(key)
  // Hari Minggu tanpa produksi: rasio tidak bisa dihitung
  if (new Date(`${key.slice(0, 10)}T00:00:00Z`).getUTCDay() === 0) {
    return { planQty: 0, output: 0, okQty: 0, ngQty: 0, okRatio: null, achievementRatio: null, insufficientData: true }
  }
  const planQty = Math.round(2400 * scale)
  const output = Math.round((1900 + (seed % 600)) * scale)
  const ngQty = Math.round((seed % 45) * scale)
  return {
    planQty,
    output,
    okQty: output - ngQty,
    ngQty,
    okRatio: (output - ngQty) / output,
    achievementRatio: output / planQty,
    insufficientData: false
  }
}

function sumRows(rows) {
  const total = rows.reduce((sum, row) => ({
    planQty: sum.planQty + row.planQty,
    output: sum.output + row.output,
    okQty: sum.okQty + row.okQty,
    ngQty: sum.ngQty + row.ngQty
  }), { planQty: 0, output: 0, okQty: 0, ngQty: 0 })
  const insufficientData = total.output === 0
  return {
    ...total,
    okRatio: insufficientData ? null : total.okQty / total.output,
    achievementRatio: total.planQty === 0 ? null : total.output / total.planQty,
    insufficientData
  }
}

function productivityReport(filter) {
  const machineCount = filter.machineIds.length || db.get('machines').filter({ isActive: true }).size().value()
  const shifts = db.get('shifts').filter(shift => shift.isActive && (filter.shiftIds.length === 0 || filter.shiftIds.includes(shift.id))).value()
  const series = []

  for (let time = Date.parse(filter.from); time <= Date.parse(filter.to); time += 86_400_000) {
    const date = new Date(time).toISOString().slice(0, 10)
    if (filter.groupBy === 'day') {
      series.push({ productionDate: date, ...productivityRow(date, machineCount) })
    } else {
      for (const shift of shifts) {
        series.push({ productionDate: date, shiftId: shift.id, shiftName: shift.name, ...productivityRow(`${date}-${shift.id}`, machineCount / 2) })
      }
    }
  }
  return { summary: sumRows(series), series }
}

// ---------------------------------------------------------------------------
// Aplikasi HTTP
// ---------------------------------------------------------------------------

async function main() {
  // Peta izin diambil dari berkas FE yang sama (modul ES), supaya mock dan FE
  // tidak mungkin berbeda. Impor dinamis dipakai karena berkas ini CommonJS.
  const { permissionsForRole } = await import('../src/config/permissions.js')
  const auth = token => authenticate(token, { permissions: permissionsForRole })

  const app = jsonServer.create()
  const api = jsonServer.create()

  // CORS hanya untuk aplikasi Vite, tanpa credentials (BE tidak memakai cookie)
  app.use((req, res, next) => {
    if (req.headers.origin === ALLOWED_ORIGIN) {
      res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN)
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })
  // noCors: CORS sudah diatur di atas; static diarahkan ke folder yang tidak ada
  app.use(jsonServer.defaults({ noCors: true, static: path.join(__dirname, 'static') }))
  app.use(jsonServer.bodyParser)

  // Socket.IO dipasang di server HTTP yang sama dengan REST
  const httpServer = http.createServer(app)
  const io = new Server(httpServer, { cors: { origin: ALLOWED_ORIGIN } })

  // Kode mesin yang Playground-nya sedang tersambung, dipakai bersama
  // /production (yang mengisi) dan /andon (yang membaca)
  const connectedMachines = new Set()
  const andon = setupAndon({ io, db, auth, connectedMachines })
  const production = setupProduction({ io, db, auth, andon, connectedMachines, dropAckRate: DROP_ACK_RATE })

  // Khusus demo, di luar kontrak: jumlah Shoot yang tersimpan per sesi
  app.get('/__mock/cycles', (req, res) => {
    const shiftSessionId = Number(req.query.shiftSessionId)
    const rows = db.get('cycles').filter(row => !shiftSessionId || row.shiftSessionId === shiftSessionId).value()
    res.json({ data: rows, meta: { total: rows.length } })
  })

  app.use('/api/v1', (req, res, next) => setTimeout(next, DELAY_MS), api)

  // -------------------------------------------------------------------------
  // Auth
  // -------------------------------------------------------------------------

  const loginSchema = z.object({
    email: z.email('Masukkan email yang valid'),
    password: z.string({ error: 'Kata sandi wajib diisi' }).min(1, 'Kata sandi wajib diisi')
  })

  api.post('/auth/login', (req, res) => {
    const body = validate(loginSchema, req.body, res)
    if (!body) return

    const user = db.get('users').find({ email: body.email.toLowerCase() }).value()
    const role = user && db.get('roles').find({ id: user.roleId }).value()
    if (!user || user.password !== body.password || !user.isActive || !role || role.isActive === false) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', 'Email atau kata sandi salah')
    }
    res.json({ data: { token: signToken(user), user: { id: user.id, name: user.name, role: role.name } } })
  })

  // Semua rute di bawah ini wajib membawa token yang masih berlaku
  api.use((req, res, next) => {
    const header = req.headers.authorization ?? ''
    try {
      req.user = auth(header.startsWith('Bearer ') ? header.slice(7) : null)
      next()
    } catch (error) {
      sendError(res, 401, error.message)
    }
  })

  const requirePermission = (...anyOf) => (req, res, next) => {
    if (anyOf.some(permission => req.user.permissions.includes(permission))) return next()
    sendError(res, 403, 'FORBIDDEN')
  }

  // `permissions` adalah usulan ke BE; FE tetap punya cadangan bila tidak ada
  api.get('/auth/me', (req, res) => {
    const { id, name, role, permissions } = req.user
    res.json({ data: { id, name, role, permissions } })
  })

  // -------------------------------------------------------------------------
  // Shift (validasi dan bentrok data)
  // -------------------------------------------------------------------------

  api.post('/shifts', requirePermission('masterdata:write'), (req, res, next) => {
    const shift = validate(shiftSchema, req.body, res)
    if (!shift) return
    const conflict = shiftConflict(shift)
    if (conflict) return sendError(res, 409, conflict.code, conflict.message)
    req.body = shift
    next()
  })

  const roleSchema = z.object({
    name: z.string().trim().min(1, 'Nama role wajib diisi'),
    description: z.string().trim().min(1, 'Deskripsi wajib diisi'),
    isActive: z.boolean().default(true)
  })

  api.post('/roles', requirePermission('masterdata:write'), (req, res, next) => {
    const role = validate(roleSchema, req.body, res)
    if (!role) return
    const exists = db.get('roles').find(row => row.name.toLowerCase() === role.name.toLowerCase()).value()
    if (exists) return sendError(res, 409, 'ROLE_NAME_TAKEN', 'Nama role sudah digunakan')
    req.body = role
    next()
  })

  api.patch('/roles/:id', requirePermission('masterdata:write'), (req, res, next) => {
    const id = Number(req.params.id)
    const current = db.get('roles').find({ id }).value()
    if (!current) return sendError(res, 404, 'NOT_FOUND', 'Role tidak ditemukan')

    const role = validate(roleSchema, { ...current, ...req.body }, res)
    if (!role) return
    const exists = db.get('roles').find(row => row.id !== id && row.name.toLowerCase() === role.name.toLowerCase()).value()
    if (exists) return sendError(res, 409, 'ROLE_NAME_TAKEN', 'Nama role sudah digunakan')
    if (current.isActive !== false && !role.isActive) {
      const assigned = db.get('users').find({ roleId: id, isActive: true }).value()
      if (assigned) return sendError(res, 409, 'ROLE_IN_USE', 'Pindahkan atau nonaktifkan user dengan role ini terlebih dahulu')
    }
    req.body = role
    next()
  })

  const userSchema = z.object({
    name: z.string().trim().min(1, 'Nama wajib diisi'),
    email: z.email('Masukkan email yang valid').transform(value => value.toLowerCase()),
    password: z.string().min(8, 'Kata sandi minimal 8 karakter'),
    roleId: z.number().int().positive('Role wajib dipilih'),
    machineIds: z.array(z.number().int().positive()),
    isActive: z.boolean().default(true)
  })
  const userUpdateSchema = userSchema.extend({
    password: z.string().min(8, 'Kata sandi minimal 8 karakter').optional()
  })

  function validateUserRelations(user, res) {
    const role = db.get('roles').find({ id: user.roleId, isActive: true }).value()
    if (!role) {
      sendError(res, 400, 'VALIDATION_ERROR', 'Role tidak aktif atau tidak ditemukan')
      return false
    }
    const machines = db.get('machines').value()
    if (user.machineIds.some(id => !machines.some(machine => machine.id === id && machine.isActive))) {
      sendError(res, 400, 'VALIDATION_ERROR', 'Pilih mesin yang masih aktif')
      return false
    }
    return true
  }

  api.post('/users', requirePermission('masterdata:write'), (req, res, next) => {
    const user = validate(userSchema, req.body, res)
    if (!user || !validateUserRelations(user, res)) return
    const exists = db.get('users').find(row => row.email.toLowerCase() === user.email).value()
    if (exists) return sendError(res, 409, 'EMAIL_TAKEN', 'Email sudah digunakan')
    req.body = user
    next()
  })

  api.patch('/users/:id', requirePermission('masterdata:write'), (req, res, next) => {
    const id = Number(req.params.id)
    const current = db.get('users').find({ id }).value()
    if (!current) return sendError(res, 404, 'NOT_FOUND', 'User tidak ditemukan')

    const user = validate(userUpdateSchema, { ...current, ...req.body }, res)
    if (!user || !validateUserRelations(user, res)) return
    const exists = db.get('users').find(row => row.id !== id && row.email.toLowerCase() === user.email).value()
    if (exists) return sendError(res, 409, 'EMAIL_TAKEN', 'Email sudah digunakan')
    req.body = user
    next()
  })

  api.patch('/shifts/:id', requirePermission('masterdata:write'), (req, res, next) => {
    const id = Number(req.params.id)
    const current = db.get('shifts').find({ id }).value()
    if (!current) return sendError(res, 404, 'NOT_FOUND', 'Shift tidak ditemukan')

    // PATCH boleh mengirim sebagian field, jadi yang divalidasi hasil gabungannya.
    // Zod membuang field yang tidak ada di schema (termasuk id).
    const shift = validate(shiftSchema, { ...current, ...req.body }, res)
    if (!shift) return
    const conflict = shiftConflict(shift, id)
    if (conflict) return sendError(res, 409, conflict.code, conflict.message)
    req.body = shift
    next()
  })

  // -------------------------------------------------------------------------
  // Work order
  // -------------------------------------------------------------------------

  // Bentuk work order dengan mesin dan item (asumsi, lihat KONTRAK-API.md)
  function presentWorkOrder(workOrder) {
    const machine = db.get('machines').find({ id: workOrder.machineId }).value()
    const item = db.get('items').find({ id: workOrder.itemId }).value()
    return {
      ...workOrder,
      machine: machine && { id: machine.id, code: machine.code, name: machine.name },
      item: item && { id: item.id, partNumber: item.partNumber, partName: item.partName, plannedCtSec: item.plannedCtSec }
    }
  }

  // Operator hanya melihat work order mesin yang dipegangnya
  function visibleWorkOrders(user) {
    return db.get('workOrders').filter(row => user.role !== 'Operator' || user.machineIds.includes(row.machineId))
  }

  api.get('/work-orders', requirePermission('workorder:read'), (req, res) => {
    const page = Math.max(Number(req.query.page) || 1, 1)
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100)
    const search = String(req.query.search ?? '').trim().toLowerCase()
    const rows = visibleWorkOrders(req.user)
      .filter(row => !req.query.status || row.status === req.query.status)
      .filter((row) => {
        if (!search) return true
        const machine = db.get('machines').find({ id: row.machineId }).value()
        const item = db.get('items').find({ id: row.itemId }).value()
        return [row.number, machine?.code, machine?.name, item?.partNumber, item?.partName]
          .some(value => String(value ?? '').toLowerCase().includes(search))
      })
      .value()
    res.json({
      data: rows.slice((page - 1) * limit, page * limit).map(presentWorkOrder),
      meta: { page, limit, total: rows.length }
    })
  })

  api.get('/work-orders/:id', requirePermission('workorder:read'), (req, res) => {
    const workOrder = visibleWorkOrders(req.user).find({ id: Number(req.params.id) }).value()
    if (!workOrder) return sendError(res, 404, 'NOT_FOUND', 'Work order tidak ditemukan')
    res.json({ data: presentWorkOrder(workOrder) })
  })

  const workOrderSchema = z.object({
    productionDate: z.string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal produksi harus YYYY-MM-DD')
      .refine((value) => {
        const date = new Date(`${value}T00:00:00Z`)
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
      }, 'Tanggal produksi tidak valid'),
    machineId: z.number().int().positive('Mesin wajib dipilih'),
    itemId: z.number().int().positive('Item wajib dipilih'),
    planQty: z.number().int().positive('Jumlah rencana harus lebih besar dari 0')
  })

  function validateWorkOrderRelations(workOrder, res) {
    const machine = db.get('machines').find({ id: workOrder.machineId, isActive: true }).value()
    const item = db.get('items').find({ id: workOrder.itemId, isActive: true }).value()
    if (!machine || !item) {
      sendError(res, 400, 'VALIDATION_ERROR', 'Pilih mesin dan item yang masih aktif')
      return false
    }
    return true
  }

  api.post('/work-orders', requirePermission('workorder:write'), (req, res) => {
    const body = validate(workOrderSchema, req.body, res)
    if (!body || !validateWorkOrderRelations(body, res)) return

    const datePart = body.productionDate.replaceAll('-', '')
    const prefix = `PROD-${datePart}-`
    const sequence = db.get('workOrders')
      .value()
      .filter(row => row.number.startsWith(prefix))
      .reduce((max, row) => Math.max(max, Number(row.number.slice(prefix.length)) || 0), 0) + 1
    const workOrder = {
      id: db.get('workOrders').value().reduce((max, row) => Math.max(max, row.id), 0) + 1,
      number: `${prefix}${String(sequence).padStart(4, '0')}`,
      ...body,
      status: 'DRAFT'
    }
    db.get('workOrders').push(workOrder).write()
    res.status(201).json({ data: presentWorkOrder(workOrder) })
  })

  api.patch('/work-orders/:id', (req, res) => {
    const id = Number(req.params.id)
    const current = db.get('workOrders').find({ id }).value()
    if (!current) return sendError(res, 404, 'NOT_FOUND', 'Work order tidak ditemukan')

    if (req.body.status === 'APPROVED') {
      if (!req.user.permissions.includes('workorder:approve')) return sendError(res, 403, 'FORBIDDEN')
      if (current.status !== 'DRAFT') return sendError(res, 409, 'INVALID_TRANSITION', 'Hanya work order DRAFT yang dapat disetujui')
      const updated = db.get('workOrders').find({ id }).assign({ status: 'APPROVED' }).write()
      return res.json({ data: presentWorkOrder(updated) })
    }

    if (!req.user.permissions.includes('workorder:write')) return sendError(res, 403, 'FORBIDDEN')
    if (current.status !== 'DRAFT') return sendError(res, 409, 'INVALID_TRANSITION', 'Work order yang sudah disetujui tidak dapat diubah')
    const body = validate(workOrderSchema, { ...current, ...req.body }, res)
    if (!body || !validateWorkOrderRelations(body, res)) return
    const updated = db.get('workOrders').find({ id }).assign(body).write()
    res.json({ data: presentWorkOrder(updated) })
  })

  api.delete('/work-orders/:id', requirePermission('workorder:write'), (req, res) => {
    const id = Number(req.params.id)
    const workOrder = db.get('workOrders').find({ id }).value()
    if (!workOrder) return sendError(res, 404, 'NOT_FOUND', 'Work order tidak ditemukan')
    if (workOrder.status !== 'DRAFT') return sendError(res, 409, 'INVALID_TRANSITION', 'Hanya work order DRAFT yang dapat dihapus')
    const hasSession = db.get('shiftSessions').find({ workOrderId: id }).value()
    if (hasSession) return sendError(res, 409, 'WORK_ORDER_IN_USE', 'Work order yang sudah memiliki sesi shift tidak dapat dihapus')
    db.get('workOrders').remove({ id }).write()
    res.json({ data: workOrder })
  })

  // -------------------------------------------------------------------------
  // Sesi shift (start, finish, NG)
  // -------------------------------------------------------------------------

  const startSchema = z.object({ workOrderId: z.number({ error: 'workOrderId wajib diisi' }).int() })
  const defectSchema = z.object({
    defectId: z.number({ error: 'Jenis defect wajib dipilih' }).int(),
    qty: z.number({ error: 'Jumlah wajib diisi' }).int('Harus bilangan bulat').min(1, 'Jumlah minimal 1'),
    note: z.string().max(200, 'Catatan maksimal 200 karakter').optional()
  })

  function findOwnSession(req, res) {
    const session = db.get('shiftSessions').find({ id: Number(req.params.id) }).value()
    if (!session || !req.user.machineIds.includes(session.machineId)) {
      sendError(res, 404, 'NOT_FOUND', 'Sesi shift tidak ditemukan')
      return null
    }
    if (session.finishedAt) {
      sendError(res, 409, 'SESSION_CLOSED', 'Sesi shift sudah diakhiri')
      return null
    }
    return session
  }

  api.post('/shift-sessions', requirePermission('production:operate'), (req, res) => {
    const body = validate(startSchema, req.body, res)
    if (!body) return

    const workOrder = visibleWorkOrders(req.user).find({ id: body.workOrderId }).value()
    if (!workOrder) return sendError(res, 404, 'NOT_FOUND', 'Work order tidak ditemukan')
    if (workOrder.status !== 'APPROVED') {
      return sendError(res, 409, 'INVALID_TRANSITION', 'Work order belum disetujui')
    }

    const result = production.startSession(workOrder, req.user.id)
    if (result.error) {
      return sendError(res, 409, result.error.code, result.error.message, result.error.details)
    }
    res.status(201).json({ data: result.session })
  })

  api.post('/shift-sessions/:id/finish', requirePermission('production:operate'), (req, res) => {
    const session = findOwnSession(req, res)
    if (!session) return
    res.json({ data: production.finishSession(session) })
  })

  api.post('/shift-sessions/:id/defects', requirePermission('production:operate'), (req, res) => {
    const session = findOwnSession(req, res)
    if (!session) return
    const body = validate(defectSchema, req.body, res)
    if (!body) return

    if (!db.get('defects').find({ id: body.defectId }).value()) {
      return sendError(res, 404, 'NOT_FOUND', 'Jenis defect tidak ditemukan')
    }
    const output = db.get('cycles').filter({ shiftSessionId: session.id }).size().value()
    const ngSoFar = db.get('sessionDefects').filter({ shiftSessionId: session.id }).sumBy('qty').value()
    if (ngSoFar + body.qty > output) {
      return sendError(res, 422, 'NG_EXCEEDS_ACTUAL', `Total NG (${ngSoFar + body.qty}) melebihi output aktual (${output})`)
    }

    const record = {
      id: crypto.randomUUID(),
      shiftSessionId: session.id,
      ...body,
      createdAt: new Date().toISOString()
    }
    db.get('sessionDefects').push(record).write()
    res.status(201).json({ data: record })
  })

  // -------------------------------------------------------------------------
  // Laporan
  // -------------------------------------------------------------------------

  api.get('/reports/productivity', requirePermission('analytics:read'), (req, res) => {
    const { filter, error } = parseReportFilter(req.query)
    if (error) return sendError(res, 400, 'INVALID_FILTER', error)
    res.json({
      data: productivityReport(filter),
      meta: { filter, generatedAt: new Date().toISOString() }
    })
  })

  // -------------------------------------------------------------------------
  // Masterdata generik lewat json-server
  // -------------------------------------------------------------------------

  // Alamat REST memakai kebab-case, nama koleksi di db.json camelCase
  const COLLECTIONS = {
    'roles': 'roles',
    'users': 'users',
    'shifts': 'shifts',
    'machines': 'machines',
    'items': 'items',
    'abnormalities': 'abnormalities',
    'production-setups': 'productionSetups',
    'defects': 'defects'
  }

  api.use((req, res, next) => {
    const [, segment, id, ...rest] = req.path.split('/')
    const collection = COLLECTIONS[segment]
    // Tabel transaksi (cycles, stateEvents, ...) tidak dibuka lewat REST generik
    if (!collection || rest.length > 0) return sendError(res, 404, 'NOT_FOUND', 'Endpoint tidak ditemukan')

    if (req.method === 'GET') {
      // Layar Andon (peran Display) butuh daftar mesin untuk memilih layar
      const allowed = collection === 'machines' ? ['masterdata:read', 'andon:read'] : ['masterdata:read']
      if (!allowed.some(permission => req.user.permissions.includes(permission))) return sendError(res, 403, 'FORBIDDEN')
    } else if (req.method === 'DELETE') {
      return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Data tidak dihapus. Nonaktifkan dengan PATCH { "isActive": false }')
    } else if (!req.user.permissions.includes('masterdata:write')) {
      return sendError(res, 403, 'FORBIDDEN')
    }

    // Parameter kontrak BE diterjemahkan ke parameter json-server
    if (req.method === 'GET' && !id) {
      const { search, active, page, limit, ...filters } = req.query
      res.locals.page = Math.max(Number(page) || 1, 1)
      res.locals.limit = Math.min(Math.max(Number(limit) || 20, 1), 100)
      req.query = {
        ...filters,
        ...(search ? { q: search } : {}),
        ...(active === 'true' || active === 'false' ? { isActive: active } : {}),
        _page: String(res.locals.page),
        _limit: String(res.locals.limit)
      }
    }
    req.url = req.url.replace(`/${segment}`, `/${collection}`)
    next()
  })

  // Semua respons json-server dibungkus amplop { data, meta }
  router.render = (req, res) => {
    const data = res.locals.data
    // Kata sandi pengguna tidak pernah dikirim balik
    const present = (item) => {
      if (!item || !('password' in item)) return item
      const copy = { ...item }
      delete copy.password
      return copy
    }

    if (res.statusCode === 404) return sendError(res, 404, 'NOT_FOUND')
    if (req.method === 'GET' && Array.isArray(data)) {
      return res.json({
        data: data.map(present),
        meta: { page: res.locals.page, limit: res.locals.limit, total: Number(res.getHeader('X-Total-Count') ?? data.length) }
      })
    }
    res.json({ data: present(data) })
  }

  api.use(router)

  httpServer.listen(PORT, () => {
    console.log(`API tiruan:  http://localhost:${PORT}/api/v1`)
    console.log(`Socket.IO:   http://localhost:${PORT}/production dan /andon`)
    console.log('Akun contoh: admin@, supervisor@, operator@, display@contoh.id (kata sandi password123)')
    console.log(`Umur token ${TOKEN_TTL_S} detik${DROP_ACK_RATE > 0 ? `, ${DROP_ACK_RATE * 100}% ack dibuang` : ''}`)
  })

  if (AUTO_SHOOT) production.startAutoShoot('MC-03')
}

main()
