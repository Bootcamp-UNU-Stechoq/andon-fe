export const MASTERDATA_CONFIG = {
  roles: {
    resource: '/roles',
    title: 'Role',
    singular: 'role',
    icon: 'i-lucide-shield',
    notice: 'Nama role bawaan tidak dapat diubah karena menjadi dasar izin akses. Role baru tidak mendapat izin secara otomatis.',
    fields: [
      { key: 'name', label: 'Nama role', placeholder: 'Contoh: Supervisor', readonlyOnEdit: true },
      { key: 'description', label: 'Deskripsi', placeholder: 'Tanggung jawab role' }
    ]
  },
  users: {
    resource: '/users',
    title: 'User',
    singular: 'user',
    icon: 'i-lucide-users',
    fields: [
      { key: 'name', label: 'Nama', placeholder: 'Nama lengkap' },
      { key: 'email', label: 'Email', type: 'email', placeholder: 'nama@contoh.id' },
      { key: 'password', label: 'Kata sandi', type: 'password', placeholder: 'Minimal 8 karakter', table: false },
      { key: 'roleId', label: 'Role', type: 'select', lookup: '/roles' },
      { key: 'machineIds', label: 'Mesin', type: 'multi-select', lookup: '/machines' }
    ]
  },
  machines: {
    resource: '/machines',
    title: 'Mesin',
    singular: 'mesin',
    icon: 'i-lucide-cog',
    fields: [
      { key: 'code', label: 'Kode mesin', placeholder: 'Contoh: MC-01' },
      { key: 'name', label: 'Nama mesin', placeholder: 'Contoh: Press 01' },
      { key: 'line', label: 'Lini produksi', placeholder: 'Contoh: Line A' }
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
      { key: 'code', label: 'Kode abnormality', placeholder: 'Contoh: AB-01' },
      { key: 'name', label: 'Nama abnormality', placeholder: 'Contoh: Material habis' }
    ]
  },
  'production-setups': {
    resource: '/production-setups',
    title: 'Setup Produksi',
    singular: 'setup produksi',
    icon: 'i-lucide-settings-2',
    fields: [
      { key: 'code', label: 'Kode setup', placeholder: 'Contoh: ST-01' },
      { key: 'name', label: 'Nama setup', placeholder: 'Contoh: Ganti mold' }
    ]
  },
  defects: {
    resource: '/defects',
    title: 'Defect',
    singular: 'defect',
    icon: 'i-lucide-scan-x',
    fields: [
      { key: 'code', label: 'Kode defect', placeholder: 'Contoh: DF-01' },
      { key: 'name', label: 'Nama defect', placeholder: 'Contoh: Short shot' }
    ]
  }
}
