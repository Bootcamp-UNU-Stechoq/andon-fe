// Nilai enum BE → teks yang dibaca pengguna. Yang dikirim ke BE tetap nilai aslinya.
const CAUSE_GROUPS = {
  MAN: 'Manusia',
  MACHINE: 'Mesin',
  MATERIAL: 'Material',
  METHOD: 'Metode',
  ENVIRONMENT: 'Lingkungan'
}
const DEFECT_ACTIONS = { REWORK: 'Rework (perbaiki)', SCRAP: 'Scrap (buang)' }

export const MASTERDATA_CONFIG = {
  roles: {
    resource: '/roles',
    title: 'Peran',
    singular: 'peran',
    icon: 'i-lucide-shield',
    notice: 'Nama peran bawaan tidak dapat diubah karena menjadi dasar izin akses. Peran baru tidak mendapat izin secara otomatis.',
    fields: [
      { key: 'name', label: 'Nama peran', placeholder: 'Contoh: Supervisor', readonlyOnEdit: true },
      { key: 'description', label: 'Deskripsi', optional: true, placeholder: 'Tanggung jawab peran' }
    ]
  },
  users: {
    roleFilter: true,
    resource: '/users',
    title: 'Pengguna',
    singular: 'pengguna',
    icon: 'i-lucide-users',
    fields: [
      { key: 'name', label: 'Nama', placeholder: 'Nama lengkap' },
      // Di tabel, email tampil di bawah nama (MasterdataCrud.vue)
      { key: 'email', label: 'Email', type: 'email', placeholder: 'nama@contoh.id', table: false },
      { key: 'nik', label: 'NIK', pattern: /^[A-Za-z0-9-]{1,20}$/, placeholder: 'Contoh: OP-001' },
      { key: 'password', label: 'Kata sandi', type: 'password', placeholder: 'Minimal 8 karakter', table: false },
      { key: 'roleId', label: 'Peran', type: 'select', lookup: '/roles' },
      { key: 'machineIds', label: 'Mesin', type: 'multi-select', lookup: '/machines' }
    ]
  },
  machines: {
    resource: '/machines',
    title: 'Mesin',
    singular: 'mesin',
    icon: 'i-lucide-cog',
    fields: [
      { key: 'code', label: 'Kode mesin', readonlyOnEdit: true, pattern: /^MC-/, placeholder: 'Contoh: MC-01' },
      { key: 'name', label: 'Nama mesin', placeholder: 'Contoh: Press 01' },
      { key: 'line', label: 'Lini produksi', placeholder: 'Contoh: Line A' },
      { key: 'itemIds', label: 'Item yang dapat diproduksi', type: 'multi-select', lookup: '/items' }
    ]
  },
  items: {
    resource: '/items',
    title: 'Item',
    singular: 'item',
    icon: 'i-lucide-box',
    fields: [
      { key: 'partNumber', label: 'Nomor part', placeholder: 'Contoh: P-001' },
      { key: 'partName', label: 'Nama item', placeholder: 'Contoh: Cover A' },
      { key: 'plannedCtSec', label: 'Cycle time rencana (detik)', type: 'number' }
    ]
  },
  abnormalities: {
    resource: '/abnormalities',
    title: 'Abnormality',
    singular: 'abnormality',
    icon: 'i-lucide-triangle-alert',
    fields: [
      { key: 'code', label: 'Kode abnormality', pattern: /^AB-/, placeholder: 'Contoh: AB-01' },
      { key: 'name', label: 'Nama abnormality', placeholder: 'Contoh: Material habis' },
      { key: 'causeGroup', label: 'Kelompok penyebab', type: 'select', options: ['MAN', 'MACHINE', 'MATERIAL', 'METHOD', 'ENVIRONMENT'], optionLabels: CAUSE_GROUPS }
    ]
  },
  'production-setups': {
    resource: '/production-setups',
    title: 'Setup produksi',
    singular: 'setup produksi',
    icon: 'i-lucide-settings-2',
    fields: [
      { key: 'code', label: 'Kode setup', pattern: /^ST-/, placeholder: 'Contoh: ST-01' },
      { key: 'name', label: 'Nama setup', placeholder: 'Contoh: Ganti mold' },
      { key: 'standardMinutes', label: 'Waktu standar (menit)', type: 'number', integer: true }
    ]
  },
  defects: {
    resource: '/defects',
    title: 'Defect',
    singular: 'defect',
    icon: 'i-lucide-scan-x',
    fields: [
      { key: 'code', label: 'Kode defect', pattern: /^DF-/, placeholder: 'Contoh: DF-01' },
      { key: 'name', label: 'Nama defect', placeholder: 'Contoh: Short shot' },
      { key: 'action', label: 'Tindakan', type: 'select', options: ['REWORK', 'SCRAP'], optionLabels: DEFECT_ACTIONS }
    ]
  }
}

export const CONFLICT_FIELDS = {
  MACHINE_CODE_TAKEN: 'code',
  ITEM_PART_NUMBER_TAKEN: 'partNumber',
  ABNORMALITY_CODE_TAKEN: 'code',
  PRODUCTION_SETUP_CODE_TAKEN: 'code',
  DEFECT_CODE_TAKEN: 'code',
  ROLE_NAME_TAKEN: 'name',
  USER_EMAIL_TAKEN: 'email',
  USER_NIK_TAKEN: 'nik'
}
