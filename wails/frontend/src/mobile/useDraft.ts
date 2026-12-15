import { App } from '@capacitor/app'
import { useCallback, useEffect, useRef, useState } from 'react'
import { saveDraft, type Draft } from './library'

// Record edits immediately; throttle disk writes, not the editor. IndexedDB
// orders read/write transactions on the same stores. Only the newest commit
// may clear the dirty flag or allow the workspace to close.
export function useDraft(id: number, initial: Draft) {
  const [draft, setDraft] = useState(initial)
  const [status, setStatus] = useState<'Saved' | 'Saving…' | 'Retry save'>('Saved')
  const pending = useRef<Draft | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
    const snapshot = pending.current
    if (!snapshot) return true
    try {
      await saveDraft(id, snapshot)
      if (pending.current === snapshot) {
        pending.current = null
        setStatus('Saved')
      }
      return !pending.current
    } catch {
      if (pending.current === snapshot) setStatus('Retry save')
      return false
    }
  }, [id])

  function change(next: Draft) {
    pending.current = next
    setDraft(next)
    setStatus('Saving…')
    timer.current ??= window.setTimeout(flush, 500)
  }

  useEffect(() => {
    const pause = App.addListener('pause', () => { void flush() })
    window.addEventListener('pagehide', flush)
    return () => {
      void pause.then(handle => handle.remove())
      window.removeEventListener('pagehide', flush)
      window.clearTimeout(timer.current)
    }
  }, [flush])

  return { draft, status, change, flush }
}
