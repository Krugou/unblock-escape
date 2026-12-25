import { defineConfig } from 'vite';
import pwa from './pwa-plugin.js';

// Relative base so the build works under https://<user>.github.io/<repo>/.
export default defineConfig({ plugins: [pwa()], base: './' });
