import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'
import { App } from './App.tsx'
import { applyLook } from './theme.ts'

applyLook()

createRoot(document.getElementById('root')!).render(<App />)
