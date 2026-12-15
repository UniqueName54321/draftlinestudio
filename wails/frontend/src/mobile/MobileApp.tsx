import { useEffect, useRef, useState } from 'react'
import { App } from '@capacitor/app'
import RecentCover from '../components/RecentCover'
import { avatarColor } from '../utils/accentColor'
import { newProject } from './archive'
import { importFile } from './files'
import { createDraft, deleteDraft, listBooks, openDraft, type Draft, type LibraryEntry } from './library'
import { useBackButton, useMobileViewport } from './lifecycle'
import Workspace from './Workspace'
import BookForm from './BookForm'

export default function MobileApp() {
  const [opened, setOpened] = useState<{ id: number; draft: Draft } | null>(null)
  useMobileViewport()
  return (
    <main className="mobile-app">
      {opened
        ? <Workspace id={opened.id} initial={opened.draft} close={() => setOpened(null)} />
        : <Library open={setOpened} />}
    </main>
  )
}

function Library({ open }: { open: (entry: { id: number; draft: Draft }) => void }) {
  const [books, setBooks] = useState<LibraryEntry[]>([])
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { void run(async () => setBooks(await listBooks())) }, [])
  useBackButton(() => {
    if (creating) setCreating(false)
    else void App.minimizeApp()
  })

  function remove(entry: LibraryEntry) {
    if (!window.confirm(`Delete “${entry.title}” and its edits from this device? Export a copy first if you want to keep it.`)) return
    void run(async () => {
      await deleteDraft(entry.id)
      setBooks(books.filter(book => book.id !== entry.id))
    })
  }

  return (
    <section className="mobile-library sgw-screen" aria-label="Library" aria-busy={busy}>
      <div className="sgw-glow sgw-glow-brand" />
      <div className="sgw-main-inner">
        <div className="sgw-rail-logo" role="img" aria-label="Draftline" />
        {error && <p role="alert">{error}</p>}
        {creating ? (
          <BookForm cancel={() => setCreating(false)} busy={busy} commit={(title, author) => {
            void run(async () => open(await createDraft(newProject(title, author))))
          }} />
        ) : (
          <>
            {!books.length && !busy && <h1>Every book begins with a blank page.</h1>}
            <div className="mobile-actions">
              <button className="sgw-open-btn" disabled={busy} onClick={() => { setError(''); setCreating(true) }}>New Book</button>
              <button className="mobile-button" disabled={busy} onClick={() => fileInput.current?.click()}>Import Book</button>
              {/* Unknown file extensions can be disabled in iOS Files when filtered. Validate the archive itself. */}
              <input hidden type="file" ref={fileInput} onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void run(async () => open(await createDraft(await importFile(file))))
              }} />
            </div>
            <p className="mobile-hint">Import a .draftline file to edit a local copy. Export your book to back it up or move it to another device.</p>
            {busy && <p role="status">Opening library…</p>}
            {books.length > 0 && <h2 className="sgw-slabel">On this device</h2>}
            {books.map(book => (
              <div className="mobile-book" key={book.id}>
                <button className="sgw-row" disabled={busy} onClick={() => void run(async () => open(await openDraft(book.id)))}>
                  <RecentCover coverKey="" name={book.title} accent={avatarColor(book.title)} size="mini" />
                  <span className="sgw-row-text">
                    <span className="sgw-row-title">{book.title || 'Untitled'}</span>
                    {book.author && <span className="sgw-row-meta">{book.author}</span>}
                    <span className="sgw-row-meta">{book.chapters} {book.chapters === 1 ? 'chapter' : 'chapters'} · {new Date(book.updated).toLocaleDateString()}</span>
                  </span>
                </button>
                <button className="mobile-icon" disabled={busy} aria-label={`Delete ${book.title}`} onClick={() => remove(book)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></svg>
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  )
}

