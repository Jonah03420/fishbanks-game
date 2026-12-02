import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The charts library (recharts and its dependencies) goes into its own
// 'charts' chunk; it is only needed by the lazily loaded game/end screens.
const CHART_PACKAGES = /[\\/]node_modules[\\/](recharts|victory-vendor|d3-[^\\/]+|internmap|@reduxjs|react-redux|redux|redux-thunk|reselect|immer|es-toolkit|decimal\.js-light|eventemitter3|tiny-invariant|clsx|use-sync-external-store)[\\/]/

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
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
