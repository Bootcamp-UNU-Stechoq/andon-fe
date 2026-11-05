# Kontrak API

Kontrak antara FE dan BE yang dipakai starter repo ini dan ditiru persis oleh API tiruan (`mock/server.cjs`, `mock/production.cjs`, `mock/andon.cjs`).

- **Acuan utama:** [Modul Ajar Backend](https://claude.ai/code/artifact/4cefc4db-3f22-4e97-9dbf-8f62d4dca421) (disingkat **BE Pn** untuk pertemuan ke-n) dan ringkasannya di bagian "Kontrak dengan BE" pada Silabus FE.
- Bagian bertanda **(asumsi)** belum tertulis di modul BE. Bagian itu dipilih FE agar mock bisa berjalan, dan dibawa ke BE sebelum P04, 2 Nov (lihat [bagian 11](#11-pertanyaan-untuk-be)).
- Bila kontrak final berbeda, ubah **hanya** berkas pemetaan di tabel berikut. Halaman tidak perlu ikut diubah.

| Bagian | Berkas FE yang menyesuaikan | Pemutus | Tenggat |
| --- | --- | --- | --- |
| Amplop respons dan error | `src/api/client.js`, `src/api/errors.js` | Tim BE | 2 Nov |
| Auth dan izin | `src/api/auth.js`, `src/stores/auth.js`, `src/config/permissions.js` | Amel (BE P5) | 2 Nov |
| Masterdata (shift sebagai acuan) | `src/api/shifts.js` dan `src/api/<entitas>.js` | Amel | 2 Nov |
| Event Playground | `src/composables/useEventQueue.js`, `src/api/shiftSessions.js` | Bagus | 16 Nov |
| Keadaan penuh Andon | `fromSnapshot()` dan `applyAndonChange()` di `src/stores/machineLive.js` | Shodik | 30 Nov |
| Laporan Analytics | `src/api/reports.js` | Rosa dan Safiar | sebelum P10 |

---

## 1. Umum

- REST di `${VITE_API_URL}/api/v1`, Socket.IO di `${VITE_API_URL}/<namespace>`. Bawaan `VITE_API_URL=http://localhost:3000` (port BE). Tidak ada variabel URL socket terpisah.
- Body dan respons berupa JSON. Nama field `camelCase`; status aktif memakai `isActive`.
- **Semua waktu dalam UTC** (ISO 8601, misalnya `2026-10-06T01:00:00.000Z`). FE menampilkannya dalam WIB (`Asia/Jakarta`). Pengecualian: jam shift (`HH:mm`) dan tanggal produksi (`YYYY-MM-DD`) ditulis dalam WIB karena keduanya jam/tanggal dinding pabrik.
- Semua endpoint selain `POST /auth/login` wajib membawa `Authorization: Bearer <token>`.
- CORS hanya untuk `http://localhost:5173`, **tanpa credentials** (BE tidak memakai cookie).
- Rasio (OK ratio, OEE, pencapaian) dikirim sebagai **pecahan** 0–1. FE tidak menghitung KPI apa pun.

### Respons sukses

```json
{ "data": { "id": 1, "name": "Pagi" } }
{ "data": [ { "id": 1 } ], "meta": { "page": 1, "limit": 20, "total": 3 } }
```

`unwrap()` di `src/api/client.js` mengembalikan `data` untuk detail, buat, dan ubah; `unwrapList()` mengembalikan `{ rows, meta }` untuk daftar.

### Respons gagal

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Data tidak valid", "details": [ { "path": ["name"], "message": "Nama shift wajib diisi", "code": "too_small" } ] } }
```

Pesan berbahasa Indonesia. FE menormalkannya menjadi `ApiError { status, code, message, details, fieldErrors }` (`src/api/errors.js`). `fieldErrors` diisi dari `details` bila `code = VALIDATION_ERROR`, dengan `path[0]` sebagai nama field. Kegagalan jaringan menjadi `code: 'NETWORK_ERROR'` dengan pesan "Server tidak dapat dihubungi".

| Status | Kode | Kapan | Perlakuan FE |
| --- | --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Body tidak valid; `details` = isu Zod | Pesan di bawah field terkait |
| 400 | `REASON_REQUIRED` | Alasan kosong | Pesan di form |
| 400 | `INVALID_FILTER` | Filter laporan tidak valid | Pesan di halaman |
| 401 | `UNAUTHENTICATED` | Tanpa token | Logout, ke `/login?redirect=` |
| 401 | `TOKEN_INVALID` | Token salah atau habis | Logout, ke `/login?redirect=` |
| 401 | `INVALID_CREDENTIALS` | Login gagal | Pesan di form login (tidak dialihkan) |
| 403 | `FORBIDDEN` | Tidak punya izin | Toast "Anda tidak berhak melakukan aksi ini" (tidak dialihkan) |
| 404 | `NOT_FOUND` | Data tidak ada, termasuk WO mesin lain bagi Operator | Pesan di halaman |
| 409 | `SHIFT_NAME_TAKEN`, `SHIFT_OVERLAP` **(asumsi nama kode)** | Nama shift ganda; jam bertumpang tindih | Pesan di field `name` / `startTime` |
| 409 | `ROLE_IN_USE`, `INVALID_TRANSITION`, `MACHINE_BUSY`, `SESSION_CLOSED` | Bentrok dengan data atau status | Toast atau pesan halaman |
| 422 | `NG_EXCEEDS_ACTUAL`, `INVALID_TIME`, `LATE_EVENT` | Format benar tetapi melanggar aturan bisnis | Toast atau pesan halaman |

## 2. Autentikasi dan izin (BE P5)

| Metode | Path | Body | Respons sukses |
| --- | --- | --- | --- |
| POST | `/auth/login` | `{ email, password }` | `{ data: { token, user: { id, name, role } } }` |
| GET | `/auth/me` | | `{ data: { id, name, role, permissions } }` |

- Satu access token JWT berumur **8 jam**, **tanpa refresh token**. Token habis = login ulang.
- FE menyimpan token di `localStorage` (kunci `andon.token`) agar layar kiosk tetap login setelah dimuat ulang. Risiko dan mitigasinya ditulis di `src/stores/auth.js`.
- Peran ditulis persis seperti di BE: `Operator`, `Supervisor`, `Admin`, `Display`.
- Endpoint dan halaman memeriksa **izin** berbentuk `modul:aksi`, bukan nama peran.
- Field `permissions` di `/auth/me` adalah **(asumsi)** usulan FE. Bila tidak dikirim, FE memakai `src/config/permissions.js`, salinan tabel izin seeder:

| Izin | Operator | Supervisor | Admin | Display |
| --- | --- | --- | --- | --- |
| `masterdata:read` | ✓ | ✓ | ✓ | |
| `masterdata:write` | | | ✓ | |
| `workorder:read` | ✓ (mesinnya) | ✓ | ✓ | |
| `workorder:write` | | ✓ | ✓ | |
| `workorder:approve` | | ✓ | ✓ | |
| `production:operate` | ✓ | | | |
| `analytics:read` | | ✓ | ✓ | |
| `andon:read` | | ✓ **(asumsi)** | ✓ **(asumsi)** | ✓ |

Akun contoh (hanya di mock), semuanya dengan kata sandi `password123`: `admin@contoh.id`, `supervisor@contoh.id`, `operator@contoh.id` (memegang MC-01 dan MC-02), `display@contoh.id`.

## 3. Daftar, detail, buat, dan ubah

```
GET   /shifts?search=pagi&active=true&page=1&limit=20
GET   /shifts/:id
POST  /shifts
PATCH /shifts/:id
```

| Parameter | Arti | Bawaan |
| --- | --- | --- |
| `search` | Pencarian teks | tidak ada |
| `active` | `'true'` atau `'false'` | semua |
| `page` | Nomor halaman, mulai dari 1 | 1 |
| `limit` | Baris per halaman, maksimal 100 | 20 |

- Di mock, parameter diterjemahkan ke json-server (`q`, `isActive`, `_page`, `_limit`) lalu dibungkus lewat `router.render` memakai header `X-Total-Count`. Pola yang sama berlaku untuk `/roles`, `/users`, `/shifts`, `/machines`, `/items`, `/abnormalities`, `/production-setups`, dan `/defects`.
- Baca butuh `masterdata:read`; buat dan ubah butuh `masterdata:write`. `GET /machines` juga boleh untuk `andon:read`, karena layar Andon perlu memilih mesin **(asumsi)**.
- **Tidak ada hapus** untuk data yang mungkin sudah dipakai transaksi. Nonaktifkan dengan `PATCH /:id { "isActive": false }` **(asumsi endpoint)**. Mock menjawab `DELETE` dengan `405 METHOD_NOT_ALLOWED` (kode khusus mock).

### Shift **(asumsi field, cocokkan dengan OpenAPI BE)**

```json
{ "id": 2, "name": "Malam", "startTime": "22:00", "endTime": "06:00", "breakMinutes": 45, "isActive": true }
```

- `startTime` dan `endTime` berformat `HH:mm` dalam WIB. Shift lintas tengah malam bila `endTime < startTime` (22:00–06:00 = 8 jam).
- Validasi (400 `VALIDATION_ERROR`): nama wajib; jam `HH:mm`; jam mulai ≠ jam selesai; `breakMinutes` bilangan bulat ≥ 0 dan lebih kecil dari durasi shift.
- Bentrok (409): `SHIFT_NAME_TAKEN` bila nama sudah dipakai (tidak peka huruf besar/kecil); `SHIFT_OVERLAP` bila jam bertumpang tindih dengan shift **aktif** lain, termasuk lintas tengah malam. BE belum menyebut field pada 409, jadi halaman memetakan kode ke field (`SHIFT_NAME_TAKEN → name`, `SHIFT_OVERLAP → startTime`).

### Role dan user

Role memakai field `name`, `description`, dan `isActive`. Nama role bawaan tidak dapat diubah karena izin role saat ini dipetakan dari nama tersebut; role baru tidak mendapat izin otomatis. Role yang masih digunakan user aktif tidak dapat dinonaktifkan (`409 ROLE_IN_USE`).

User memakai field `name`, `email`, `password`, `roleId`, `machineIds`, dan `isActive`. Kata sandi wajib saat membuat user (minimal 8 karakter) dan opsional saat mengubah user. Respons daftar tidak pernah mengirim kata sandi. Email harus unik; role dan semua mesin yang dipilih harus aktif.

## 4. Work order

```
GET /work-orders?status=APPROVED&page=1&limit=20
GET    /work-orders/:id
POST   /work-orders
PATCH  /work-orders/:id
DELETE /work-orders/:id
```

Daftar/detail butuh `workorder:read`; buat, ubah draft, dan hapus draft butuh `workorder:write`; persetujuan butuh `workorder:approve`. Untuk Operator, BE hanya mengirim WO mesin yang dipegangnya; WO mesin lain dijawab 404. Nomor WO dibuat mock dengan format `PROD-YYYYMMDD-NNNN`.

Mock membuat work order dalam status `DRAFT`. Hanya draft yang dapat diubah atau dihapus. Work order disetujui melalui `PATCH /work-orders/:id { "status": "APPROVED" }`; work order yang sudah disetujui tidak dapat diubah atau dihapus. Draft yang sudah memiliki sesi shift juga tidak dapat dihapus. Penghapusan draft adalah permanen; status `APPROVED` tidak bisa dibatalkan melalui endpoint ini.

Bentuk baris **(asumsi)**: field WO ditambah ringkasan mesin dan item.

```json
{
  "id": 1, "number": "PROD-20261008-0001", "productionDate": "2026-10-08", "status": "APPROVED",
  "machineId": 1, "itemId": 1, "planQty": 800,
  "machine": { "id": 1, "code": "MC-01", "name": "Press 01" },
  "item": { "id": 1, "partNumber": "P-001", "partName": "Cover A", "plannedCtSec": 30 }
}
```

## 5. Sesi shift (REST, BE P6)

Start shift, finish shift, dan input NG lewat REST. Shoot dan perubahan keadaan mesin lewat Socket.IO (bagian 7). Semua butuh `production:operate`.

| Metode | Path | Body | Respons |
| --- | --- | --- | --- |
| POST | `/shift-sessions` | `{ workOrderId }` | `201 { data: { id, workOrderId, machineId, startedAt, finishedAt } }` |
| POST | `/shift-sessions/:id/finish` | | `{ data: { ... finishedAt } }` |
| POST | `/shift-sessions/:id/defects` | `{ defectId, qty, note? }` | `201 { data: { id, shiftSessionId, defectId, qty, note, createdAt } }` |

- `409 MACHINE_BUSY` bila mesin sudah punya sesi terbuka. Mock mengisi `details: { shiftSessionId }` agar Playground bisa melanjutkan sesi itu **(asumsi)**.
- `409 SESSION_CLOSED` untuk sesi yang sudah diakhiri.
- `422 NG_EXCEEDS_ACTUAL` bila total NG melebihi output.
- Keadaan mesin setelah start shift adalah `RUNNING` **(asumsi)**.

## 6. Socket.IO: aturan umum

- Satu koneksi per namespace. Token dikirim di handshake: `io(url, { auth: (cb) => cb({ token }) })`. Bentuk fungsi membuat setiap reconnect memakai token terbaru.
- Middleware menolak koneksi dengan `connect_error` yang `message`-nya berisi kode: `UNAUTHENTICATED` (token kosong, salah, atau habis) atau `FORBIDDEN` (tidak punya izin namespace). Koneksi yang ditolak middleware **tidak** disambung ulang otomatis oleh Socket.IO; FE memanggil `connect()` lagi setelah login.
- Room hilang saat koneksi putus. Klien mengirim ulang `join` / `andon:subscribe` **setiap kali tersambung**.
- Ack gagal berbentuk `{ ok: false, error: { code, message } }`. FE mengubahnya menjadi `ApiError` lewat `fromAck()`.

## 7. Namespace `/production` (BE P6–P7)

Izin `production:operate`.

| Event (klien → server) | Payload | Ack sukses |
| --- | --- | --- |
| `join` | `{ shiftSessionId }` | `{ ok: true }` |
| `shoot` | `{ messageId, shiftSessionId, occurredAt }` | `{ ok: true, output }` (output mutlak, bukan selisih) |
| `state` | `{ messageId, shiftSessionId, event, occurredAt, abnormalityId?, productionSetupId? }` | `{ ok: true, state, since, duplicate? }` |

- `event`: `ABNORMALITY_START` (wajib `abnormalityId`), `ABNORMALITY_END`, `BREAK_START`, `BREAK_END`, `SETUP_START` (wajib `productionSetupId`), `SETUP_END`.
- `messageId` (UUID) dan `occurredAt` dibuat FE **saat tombol ditekan**. Server idempoten terhadap `messageId`: kiriman ganda dijawab sama seperti kiriman pertama (mock menambahkan `duplicate: true`, juga pada ack `shoot`). Server baru mengirim ack setelah data tersimpan.
- Kode ack gagal: `INVALID_TRANSITION`, `MACHINE_NOT_RUNNING` (Shoot saat bukan `RUNNING`), `SESSION_CLOSED`, `INVALID_TIME` (waktu di masa depan atau sebelum shift dimulai), `LATE_EVENT` (terjadi sebelum keadaan berjalan dimulai), `VALIDATION_ERROR`, `NOT_FOUND`.
- Event satu mesin diproses berurutan.

Tabel transisi keadaan **(asumsi, cocokkan dengan tabel BE P7)**:

| Keadaan | Event yang sah → keadaan baru |
| --- | --- |
| `RUNNING` | `ABNORMALITY_START → STOP`, `BREAK_START → BREAK`, `SETUP_START → SETUP` |
| `STOP` | `ABNORMALITY_END → RUNNING` |
| `BREAK` | `BREAK_END → RUNNING` |
| `SETUP` | `SETUP_END → RUNNING` |
| `IDLE` | (tidak ada; mesin tanpa sesi shift) |

## 8. Namespace `/andon` (BE P9)

Izin `andon:read`. Layar Andon login dengan akun berperan `Display`.

| Arah | Event | Payload |
| --- | --- | --- |
| klien → server | `andon:subscribe` | kode mesin (string), misalnya `'MC-01'`. Ack `{ ok: true, data: <keadaan penuh> }` **(asumsi bentuk ack)** |
| server → klien | `andon:change` | `{ machineCode, type, ...nilai mutlak, serverTime }` **(asumsi nama `machineCode`)** |
| server → klien | `alert:line` | `{ machineCode, abnormality: { id, code, name }, since, serverTime }` ke seluruh layar **(asumsi isi)** |

Jenis `andon:change`:

| `type` | Isi |
| --- | --- |
| `cycle` | `{ output, lastCtSec, occurredAt }` |
| `state` | `{ state, since }` |
| `hourly` | `{ rows, downtimeSec }`, dikirim berkala (mock: tiap 60 detik). `downtimeSec` **(asumsi)**: tanpa ini downtime di layar hanya berubah saat subscribe ulang |
| `connection` | `{ isConnected }`: simulator Playground mesin itu tersambung atau tidak |

- Latensi untuk mode debug = `serverTime − occurredAt` pada perubahan `cycle`. Target BE: kurang dari 2 detik.
- Layar ditandai **tidak mutakhir** hanya saat socket layar terputus, bukan karena lama tidak ada perubahan (server hanya mengirim saat ada perubahan).
- Saat menerima `connection` dengan `isConnected: true`, FE subscribe ulang untuk mengambil work order atau sesi yang mungkin baru, karena keduanya hanya ada di keadaan penuh **(asumsi perilaku; usulan ke BE: event perubahan sesi)**.

### Keadaan penuh **(asumsi, tenggat BE 30 Nov)**

Pemetaannya dikumpulkan di `fromSnapshot()` (`src/stores/machineLive.js`).

```json
{
  "machine": { "code": "MC-01", "name": "Press 01" },
  "workOrder": { "number": "PROD-20261201-0001", "partNumber": "P-001", "partName": "Cover A", "plannedCtSec": 30, "planQty": 800 },
  "state": { "state": "RUNNING", "since": "2026-12-01T00:00:00.000Z" },
  "output": 431, "lastCtSec": 31.2,
  "abnormality": null,
  "planning": { "segments": [{ "row": "actual", "start": "2026-12-01T00:00:00.000Z", "end": "2026-12-01T01:00:00.000Z", "kind": "production" }] },
  "hourly": [{ "hourStart": "2026-12-01T00:00:00.000Z", "actual": 110, "plan": 120, "ng": 2, "setupSec": 0, "abnormalitySec": 300 }],
  "downtimeSec": 1500,
  "isConnected": true,
  "serverTime": "2026-12-01T03:35:10.000Z"
}
```

- `workOrder` bernilai `null` dan `state.state` bernilai `IDLE` bila mesin tidak punya sesi terbuka.
- `abnormality` saat `STOP`: `{ id, code, name, since }`.
- `planning.segments[].row`: `monthly`, `daily`, `actual`. `kind`: `production`, `setup`, `break`, `idle`, `abnormality`. Waktu dalam UTC.

## 9. Laporan Analytics (BE P10)

```
GET /reports/productivity|defects|downtime|oee?from=2026-10-01&to=2026-10-07&machineIds=1,3&shiftIds=1&itemIds=2&groupBy=day
```

| Parameter | Arti |
| --- | --- |
| `from`, `to` | Tanggal produksi WIB `YYYY-MM-DD`, wajib, rentang maksimal 92 hari |
| `machineIds`, `shiftIds`, `itemIds` | ID dipisah koma, opsional |
| `groupBy` | `day` atau `shift` |

- Respons `{ data: { summary, series }, meta: { filter, generatedAt } }`. Filter tidak valid → `400 INVALID_FILTER`.
- Query URL halaman Analytics memakai nama parameter yang sama, jadi bisa diteruskan langsung ke API.
- Mock hanya menyediakan `/reports/productivity`. Bentuk barisnya **(asumsi nama field)**:

```json
{
  "summary": { "planQty": 21600, "output": 19941, "okQty": 19755, "ngQty": 186, "okRatio": 0.9907, "achievementRatio": 0.9232, "insufficientData": false },
  "series": [
    { "productionDate": "2026-10-01", "shiftId": 1, "shiftName": "Pagi", "planQty": 3600, "output": 3081, "okQty": 3030, "ngQty": 51, "okRatio": 0.9834, "achievementRatio": 0.8558, "insufficientData": false }
  ]
}
```

- `shiftId` dan `shiftName` hanya ada bila `groupBy=shift`.
- Baris tanpa produksi dikirim dengan `insufficientData: true` dan rasio `null`; FE menampilkan `-`, tetapi angka 0 tetap 0.
- Laporan defect (Pareto) diasumsikan sudah terurut turun dan membawa `cumulativePct` sebagai **pecahan** 0–1 **(asumsi)**; contohnya ada di `src/pages/contoh/grafik.vue`.

## 10. Khusus server tiruan (di luar kontrak)

| Hal | Kegunaan |
| --- | --- |
| `GET /__mock/cycles?shiftSessionId=1` | Shoot yang tersimpan untuk satu sesi (tanpa token), bukti tidak ada data ganda |
| `405 METHOD_NOT_ALLOWED` untuk `DELETE` | Mengingatkan bahwa data dinonaktifkan, bukan dihapus |
| `MOCK_TOKEN_TTL`, `MOCK_DROP_ACK`, `MOCK_AUTO_SHOOT`, `MOCK_DELAY` | Lihat README |

## 11. Pertanyaan untuk BE

Dibawa ke BE sebelum P04, 2 Nov (sama dengan butir 2–8 di `docs/KEPUTUSAN.md`).

1. Apakah `/auth/me` mengirim `permissions`? (Amel)
2. Umur token 8 jam terhadap panjang shift: apa yang terjadi bila token habis di tengah shift? FE: login ulang tanpa kehilangan antrean. (Amel dan Zaky)
3. Apakah error 409 bisa menyebut field (misalnya `details: { field: 'name' }`)? (Amel)
4. Endpoint nonaktifkan dan field shift final. (Amel)
5. Bentuk keadaan penuh Andon, bentuk ack `andon:subscribe`, nama field KPI per jam, dan perubahan sesi/WO di `/andon`. (Shodik, paling lambat 30 Nov)
6. Event Change Part (2.9): belum dibuat di starter repo. (Bagus, paling lambat 16 Nov)
7. Ekspor spreadsheet di FE (SheetJS) atau BE? (Rosa dan Safiar, sebelum P10)
8. Cara Playground melanjutkan sesi terbuka setelah dimuat ulang (misalnya `GET /shift-sessions?open=true` atau `details` pada `MACHINE_BUSY`).
9. Tabel transisi keadaan mesin final (BE P7) dan keadaan awal setelah start shift.
