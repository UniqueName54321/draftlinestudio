/// <reference types="vite/client" />
import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/merriweather/300.css'
import '@fontsource/merriweather/400.css'
import '@fontsource/merriweather/700.css'
import '@fontsource/merriweather/300-italic.css'
import '@fontsource/merriweather/400-italic.css'
import '@fontsource/merriweather/700-italic.css'
import './styles/global.css'

// Select the shell at build time. The mobile bundle has no Wails runtime
// and needs the system text selection / clipboard menu on long press.
const mobile = import.meta.env.MODE === 'mobile'
if (!mobile) {
  document.addEventListener('contextmenu', e => {
    if (!(e.target as HTMLElement).closest('[data-context-menu]')) e.preventDefault()
  })
}

const shell = mobile ? import('./mobile/MobileApp') : import('./App')
void shell.then(({ default: App }) => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
