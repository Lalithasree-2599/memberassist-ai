import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The app always runs on 5173 (the API allows only this origin by default).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
