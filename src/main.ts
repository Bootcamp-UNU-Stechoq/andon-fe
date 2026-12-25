import './assets/css/main.css'

import { createApp } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { routes, handleHotUpdate } from 'vue-router/auto-routes'
import { setupLayouts } from 'virtual:generated-layouts'
import { createHead } from '@unhead/vue/client'
import { createPinia } from 'pinia'
import ui from '@nuxt/ui/vue-plugin'

import App from './App.vue'
import { installGuards } from './router/guards'
import { installChunkRecovery } from './router/recovery'
import { flattenRouteGroups } from './router/flattenRoutes'
import { setRouter } from './api/client'
import { useAuthStore } from './stores/auth'

const app = createApp(App)

// Folder rute diratakan dulu agar setiap halaman hanya memakai satu layout
// (lihat src/router/flattenRoutes.js)
function prepareRoutes(pages: readonly RouteRecordRaw[]) {
  return setupLayouts(flattenRouteGroups(pages))
}

const head = createHead()
const pinia = createPinia()
const router = createRouter({
  routes: prepareRoutes(routes as RouteRecordRaw[]),
  history: createWebHistory()
})

// Pinia dipasang lebih dulu karena guard dan api/client.js memakai store auth
app.use(head)
app.use(pinia)

// Sesi dipulihkan SEKALI sebelum router dipasang: bila ada token tersimpan,
// cek ke GET /auth/me. Dengan begitu memuat ulang halaman tidak
// mengeluarkan pengguna selama tokennya masih berlaku.
useAuthStore(pinia).restore().finally(() => {
  installGuards(router)
  installChunkRecovery(router)
  setRouter(router)
  app.use(router)
  app.use(ui)
  app.mount('#app')
})

// This will update routes at runtime without reloading the page
if (import.meta.hot) {
  handleHotUpdate(router, (newRoutes) => {
    router.clearRoutes()
    for (const route of prepareRoutes(newRoutes)) {
      router.addRoute(route)
    }
  })
}
