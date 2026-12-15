import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect, useEffectEvent } from 'react'

export function useBackButton(back: () => void) {
  const handleBack = useEffectEvent(back)
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return
    const listener = App.addListener('backButton', () => handleBack())
    return () => { void listener.then(handle => handle.remove()) }
  }, [])
}

// Keyboard presentation can shrink only the visual viewport in WKWebView.
// Don't resize the layout in response to pinch zoom.
export function useMobileViewport() {
  useEffect(() => {
    const root = document.documentElement
    const viewport = window.visualViewport
    const theme = window.matchMedia('(prefers-color-scheme: light)')
    const applyTheme = () => { root.dataset.theme = theme.matches ? 'light' : 'dark' }
    const resize = () => {
      if (!viewport || viewport.scale !== 1) return
      root.style.setProperty('--mobile-height', `${viewport.height}px`)
      root.style.setProperty('--mobile-top', `${viewport.offsetTop}px`)
    }
    applyTheme()
    resize()
    theme.addEventListener('change', applyTheme)
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    return () => {
      theme.removeEventListener('change', applyTheme)
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
    }
  }, [])
}
