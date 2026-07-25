import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// El puerto del backend se puede cambiar con la variable PORT (igual que en server/.env).
const API = 'http://127.0.0.1:' + (process.env.PORT || 3000);

// La interfaz llama a /api/... contra su propio origen y Vite lo reenvía al backend.
// Así el navegador nunca hace una petición entre orígenes distintos.
const proxy = { '/api': { target: API, changeOrigin: false } };

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: '127.0.0.1', proxy },
  preview: { port: 4173, host: '127.0.0.1', proxy },
});
