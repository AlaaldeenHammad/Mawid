// Mawid unit and DOM tests (Vitest). DOM tests opt in with: // @vitest-environment happy-dom
// Coverage gate for the whole library source (core, view, interaction, shell: ≥ 90%).
import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js', 'tests/dom/**/*.test.js'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],   // the clinic panel (src/ui/resource-picker.js) is included since Phase 4
      reporter: ['text-summary', 'text', 'json-summary'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 85 }
    }
  }
});
