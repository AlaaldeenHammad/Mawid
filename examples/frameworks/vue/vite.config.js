/**
 * Mawid Vue example: Vite config. `base: './'` so the build opens from any folder.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({ base: './', plugins: [vue()], server: { fs: { allow: ['..'] } } });
