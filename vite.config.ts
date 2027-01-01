import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/app',
  plugins: [react()],
  build: { outDir: '../../dist/app', emptyOutDir: true,
    // React changes rarely: in a file of its own it stays on the phone when the game is updated
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules/ }] } } } },
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
