/*
 * Meratakan grup rute dari folder sebelum layout dipasang.
 *
 * Masalah: halaman `pages/andon/[machine].vue` menghasilkan rute bersarang
 *   { path: '/andon', children: [{ path: ':machine', meta: { layout: 'kiosk' } }] }
 * setupLayouts() memasang layout default pada induk '/andon' DAN layout kiosk
 * pada anaknya, sehingga sidebar ikut tampil di layar kiosk.
 *
 * Solusi: grup yang tidak punya komponen sendiri (hanya folder) diratakan
 * menjadi rute biasa '/andon/:machine', sehingga setiap halaman memilih
 * tepat satu layout lewat meta.layout.
 */

function joinPath(parentPath, childPath) {
  if (childPath.startsWith('/') || !parentPath) return childPath
  if (childPath === '') return parentPath
  return `${parentPath.replace(/\/$/, '')}/${childPath}`
}

export function flattenRouteGroups(routes, parentPath = '', parentMeta = {}) {
  return routes.flatMap((route) => {
    const path = joinPath(parentPath, route.path)
    const meta = { ...parentMeta, ...route.meta }
    const isGroup = !route.component && !route.components && route.children?.length > 0

    if (isGroup) {
      return flattenRouteGroups(route.children, path, meta)
    }
    return [{ ...route, path, meta }]
  })
}
