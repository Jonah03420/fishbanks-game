import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { TooltipProvider } from '@/components/ui/tooltip'

// Native sizes (base font 16 px) and normal page scrolling; every screen is
// responsive (Tailwind breakpoints sm = 640 px, lg = 1024 px).
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TooltipProvider delayDuration={300}>
      <App />
    </TooltipProvider>
  </StrictMode>,
)
