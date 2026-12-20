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
    // npm run test:coverage: unit + integration, a summary in the terminal and an HTML report in coverage/.
    // The globe component (GlobeStage, the arc layer, the star sky) needs WebGL, so the browser tests cover it.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,vue}'],
      exclude: ['src/legacy/**', 'src/main.js', 'src/plugins/**'],
      reporter: ['text-summary', 'text', 'html'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 54, functions: 58, branches: 45, statements: 50 }, // fail if coverage slips back
    },
  },
}))
