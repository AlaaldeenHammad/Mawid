/**
 * Mawid contract tests (Phase 6): run against the built package (npm run contract builds first).
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/contract/**/*.test.js'], environment: 'node', testTimeout: 30000 } });
