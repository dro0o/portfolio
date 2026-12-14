import { createRouter, createWebHistory } from 'vue-router'

// Single page (v3). The v2 pages live in src/legacy for reference; their URLs open the card's tabs.
const page = () => import('./pages/GlobePage.vue')
const routes = [
  { path: '/', name: 'home', component: page, meta: { tab: 'about' } },
  { path: '/who', name: 'who', component: page, meta: { tab: 'about' } },
  { path: '/projects', name: 'projects', component: page, meta: { tab: 'projects' } },
  { path: '/resume', name: 'resume', component: page, meta: { tab: 'resume' } },
  { path: '/map', redirect: (to) => ({ path: '/', hash: to.query.focus ? `#${String(to.query.focus).replace(/^project:/, '')}` : '' }) },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export default createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => false, // the card scrolls itself to the selection
})
