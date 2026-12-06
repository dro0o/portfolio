import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'home', component: () => import('./pages/HomePage.vue') },
  { path: '/who', name: 'who', component: () => import('./pages/WhoPage.vue') },
  { path: '/projects', name: 'projects', component: () => import('./pages/ProjectsPage.vue') },
  { path: '/resume', name: 'resume', component: () => import('./pages/ResumePage.vue') },
  { path: '/map', name: 'map', component: () => import('./pages/MapPage.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export default createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to) {
    if (to.hash) return { el: to.hash, top: 72, behavior: 'smooth' }
    return { top: 0 }
  },
})
