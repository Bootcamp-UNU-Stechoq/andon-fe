import { describe, expect, it } from 'vitest'
import { flattenRouteGroups } from '../src/router/flattenRoutes'

const Page = { name: 'Page' }

describe('flattenRouteGroups', () => {
  it('meratakan folder menjadi rute biasa beserta meta-nya', () => {
    const routes = [
      { path: '/', component: Page },
      { path: '/andon', children: [{ path: ':machine', name: '/andon/[machine]', component: Page, meta: { layout: 'kiosk' } }] },
      { path: '/masterdata', children: [{ path: 'shifts', component: Page, meta: { roles: ['admin'] } }] },
      { path: '/analytics', children: [{ path: '', component: Page }] }
    ]

    expect(flattenRouteGroups(routes).map(route => [route.path, route.meta])).toEqual([
      ['/', {}],
      ['/andon/:machine', { layout: 'kiosk' }],
      ['/masterdata/shifts', { roles: ['admin'] }],
      ['/analytics', {}]
    ])
  })

  it('rute yang punya komponen dan anak tidak diubah strukturnya', () => {
    const routes = [{ path: '/settings', component: Page, children: [{ path: 'members', component: Page }] }]
    expect(flattenRouteGroups(routes)[0].children).toHaveLength(1)
  })

  it('folder bertingkat', () => {
    const routes = [{ path: '/a', children: [{ path: 'b', children: [{ path: 'c', component: Page }] }] }]
    expect(flattenRouteGroups(routes)[0].path).toBe('/a/b/c')
  })
})
