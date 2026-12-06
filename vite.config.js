import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import yaml from '@modyfi/vite-plugin-yaml'

// Architecture only. Site content lives in /content/*.yml.
export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true }), yaml()],
  build: { chunkSizeWarningLimit: 1500 },
})
