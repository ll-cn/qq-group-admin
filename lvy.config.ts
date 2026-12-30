import { defineConfig } from 'lvyjs';
import { fileURLToPath } from 'node:url';
export default defineConfig({ alias: { entries: [{ find: '@src', replacement: fileURLToPath(new URL('./src', import.meta.url)) }] } });
