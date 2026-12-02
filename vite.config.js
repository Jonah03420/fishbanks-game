import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The charts library (recharts and its dependencies) goes into its own
// 'charts' chunk; it is only needed by the lazily loaded game/end screens.
// clsx is deliberately NOT in the list: the UI components need it on the
// start page (class-variance-authority), so it must stay in the entry chunk.
const CHART_PACKAGES = /[\\/]node_modules[\\/](recharts|victory-vendor|d3-[^\\/]+|internmap|@reduxjs|react-redux|redux|redux-thunk|reselect|immer|es-toolkit|decimal\.js-light|eventemitter3|tiny-invariant|use-sync-external-store)[\\/]/

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // "@/..." = src/... (shadcn/ui imports; same mapping as jsconfig.json)
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // includeDependenciesRecursively: false keeps react itself out of the charts chunk
          includeDependenciesRecursively: false,
          groups: [{ name: 'charts', test: CHART_PACKAGES }],
        },
      },
    },
  },
})
