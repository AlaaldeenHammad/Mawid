/**
 * Mawid React example: Vite config. `base: './'` so the build opens from any folder.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({ base: './', plugins: [react()], server: { fs: { allow: ['..'] } } });
