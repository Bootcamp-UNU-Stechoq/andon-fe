// Peta keadaan mesin dari BE (IDLE, RUNNING, STOP, BREAK, SETUP) → label,
// warna Nuxt UI, ikon, dan kelas Tailwind.
//
// Kelas Tailwind ditulis lengkap (misal 'bg-success/10'), JANGAN disusun dari
// potongan teks seperti `bg-${color}/10`: Tailwind hanya membuat CSS untuk
// kelas yang tertulis utuh di kode sumber.
//
// Status selalu ditampilkan dengan label teks dan ikon, tidak hanya warna,
// agar tetap terbaca oleh pengguna buta warna dan dari kejauhan.

export const MACHINE_STATUS = {
  IDLE: {
    label: 'Menunggu',
    color: 'neutral',
    icon: 'i-lucide-pause',
    panelClass: 'bg-elevated ring-default',
    iconClass: 'text-muted'
  },
  RUNNING: {
    label: 'Berjalan',
    color: 'success',
    icon: 'i-lucide-play',
    panelClass: 'bg-success/10 ring-success/50',
    iconClass: 'text-success'
  },
  STOP: {
    label: 'Berhenti',
    color: 'error',
    icon: 'i-lucide-octagon-x',
    panelClass: 'bg-error/10 ring-error/50',
    iconClass: 'text-error'
  },
  BREAK: {
    label: 'Istirahat',
    color: 'warning',
    icon: 'i-lucide-coffee',
    panelClass: 'bg-warning/10 ring-warning/50',
    iconClass: 'text-warning'
  },
  SETUP: {
    label: 'Dandori',
    color: 'info',
    icon: 'i-lucide-wrench',
    panelClass: 'bg-info/10 ring-info/50',
    iconClass: 'text-info'
  }
}

// Dipakai bila server mengirim status yang belum dikenal
export const UNKNOWN_STATUS = {
  label: 'Tidak diketahui',
  color: 'neutral',
  icon: 'i-lucide-circle-help',
  panelClass: 'bg-elevated ring-default',
  iconClass: 'text-muted'
}

export function getMachineStatus(status) {
  return MACHINE_STATUS[status] ?? UNKNOWN_STATUS
}
