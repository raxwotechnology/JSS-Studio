import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['react-is', 'recharts'],
  },
  build: {
    cssTarget: 'chrome80',
    target: 'es2020',
    rolldownOptions: {
      output: {
        // Pages are split into their own chunks (see App.jsx). Group what they all share,
        // otherwise every icon becomes a separate tiny request.
        codeSplitting: {
          groups: [
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@tanstack|zustand|axios|react-hot-toast)[\\/]/ },
          ],
        },
      },
    },
  }
})

