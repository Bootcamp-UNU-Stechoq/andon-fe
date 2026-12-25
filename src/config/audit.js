// Teks untuk halaman Riwayat perubahan. Nama entitas dan field dari BE
// dibaca dari konfigurasi masterdata agar sama dengan label di formnya.
import { MASTERDATA_CONFIG } from './masterdata'

const EXTRA_FIELDS = {
  isActive: 'Status',
  password: 'Kata sandi',
  startTime: 'Jam mulai',
  endTime: 'Jam selesai',
  breakMinutes: 'Istirahat (menit)'
}

export const AUDIT_ENTITIES = {
  ...Object.fromEntries(Object.entries(MASTERDATA_CONFIG).map(([key, config]) => [key, config.title])),
  shifts: 'Shift'
}

export function auditFieldLabel(entity, field) {
  if (entity === 'shifts' && field === 'name') return 'Nama'
  return MASTERDATA_CONFIG[entity]?.fields.find(item => item.key === field)?.label ?? EXTRA_FIELDS[field] ?? field
}

/**
 * Nilai lama/baru untuk dibaca manusia.
 * `names` = { roleId: Map(id → nama), machineIds: Map, itemIds: Map }; id yang
 * tidak ditemukan ditulis '#12'.
 */
export function auditValue(entity, field, value, names = {}) {
  if (field === 'password') return '••••••'
  if (field === 'isActive') return value === null ? '-' : value ? 'Aktif' : 'Nonaktif'
  if (names[field]) {
    const text = [value].flat().filter(id => id !== null && id !== undefined)
      .map(id => names[field].get(id) ?? `#${id}`).join(', ')
    return text || '-'
  }
  const options = MASTERDATA_CONFIG[entity]?.fields.find(item => item.key === field)?.optionLabels
  if (options?.[value]) return options[value]
  if (value === null || value === undefined || value === '') return '-'
  return Array.isArray(value) ? value.join(', ') || '-' : String(value)
}
