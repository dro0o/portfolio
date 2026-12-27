import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import yaml from '@modyfi/vite-plugin-yaml'

// Architecture only. Site content lives in /content/*.yml.
export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true }), yaml()],
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // MapLibre's worker ships as .mjs; name it .js so every server (S3 included) sends it as JavaScript
        assetFileNames: (asset) => (asset.names?.[0] ?? asset.name ?? '').endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]',
      },
    },
  },
})
