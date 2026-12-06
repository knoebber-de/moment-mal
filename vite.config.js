import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run handy` serves over HTTPS (self-signed) so phones allow the
// tilt sensor; `npm run dev` stays plain HTTP.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'handy' ? [basicSsl()] : [],
  // relative paths, so the build works both at knöbber.de/ and at
  // knoebber-de.github.io/moment-mal/
  base: './',
  build: {
    // lists the licences of the bundled fonts and three.js (OFL/MIT ask for it)
    license: { fileName: 'lizenzen.txt' },
    rollupOptions: {
      // the start page plus the two legal pages
      input: { main: 'index.html', impressum: 'impressum.html', datenschutz: 'datenschutz.html' },
    },
  },
}));
