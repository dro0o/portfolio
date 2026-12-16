import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.js'

// Unit tests (tests/unit) run in Node; integration tests (tests/integration) opt into a DOM
// with `// @vitest-environment happy-dom` at the top of the file.
export default mergeConfig(viteConfig, defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js', 'tests/integration/**/*.test.js'],
    environment: 'node',
    setupFiles: ['tests/setup.js'],
    css: false,
    server: { deps: { inline: ['vuetify'] } },
  },
}))
