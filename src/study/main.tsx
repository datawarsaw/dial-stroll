import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '../styles.css'
import './study.css'
import { Study } from './Study.tsx'
import { applyLook } from '../theme.ts'

applyLook()

createRoot(document.getElementById('root')!).render(<Study />)
