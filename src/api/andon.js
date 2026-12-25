import client, { unwrap } from './client'

/** Keadaan semua mesin aktif saat ini (andon:read). Perubahannya lewat socket, lihat stores/plantOverview.js. */
export async function overview() {
  return unwrap(await client.get('/andon/overview'))
}
