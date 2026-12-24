import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Les icônes de signalement et le logo viennent des deux autres apps : une seule copie dans le dépôt.
  server: { port: 5174, strictPort: true, fs: { allow: ['..'] } },
});
