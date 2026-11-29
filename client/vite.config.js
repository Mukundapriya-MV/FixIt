import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The proxy sends /api and /uploads requests to the Express server,
// so the React code can simply call "/api/..." without CORS problems.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/uploads': 'http://localhost:5000',
    },
  },
});
