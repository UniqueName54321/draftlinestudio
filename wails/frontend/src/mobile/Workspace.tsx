import { useEffect, useState } from 'react'
import { newChapterID, nextChapterTitle } from '../store/chapters'
import type { BookData, ChapterItem, Section } from '../types/draftline'
import { applyAccent, clearAccent } from '../utils/accentColor'
import ChapterEditor from './ChapterEditor'
import BookForm from './BookForm'
import { exportFile } from './files'
import { projectForExport, type Draft } from './library'
import { useBackButton } from './lifecycle'
import { useDraft } from './useDraft'

const sections = [
  ['front_matter', 'Front Matter', 'Preface'],
  ['body', 'Manuscript', 'Chapter'],
  ['back_matter', 'Back Matter', 'Afterword'],
] as const

export default function Workspace({ id, initial, close }: { id: number; initial: Draft; close: () => void }) {
  const { draft, status, change, flush } = useDraft(id, initial)
  const { book, section, index } = draft
  const [panel, setPanel] = useState<'chapters' | 'details' | null>(null)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const chapter = section === 'copyright' ? { title: 'Copyright Page', type: 'Copyright', content: book.copyright } : book[section][index]

  useEffect(() => {
    applyAccent(book.metadata.title)
    return clearAccent
  }, [book.metadata.title])

  async function leave() {
    if (await flush()) close()
    else setPanel(null)
  }
  useBackButton(() => {
    if (panel === 'details') setPanel('chapters')
    else if (panel) setPanel(null)
    else void leave()
  })

  async function share() {
    setExporting(true)
    setError('')
    try {
      // Export the current text even if the device has refused local writes.
      await exportFile(await projectForExport(id, book))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setExporting(false)
    }
  }

  function edit(next: BookData, currentSection = section, currentIndex = index) {
    const metadata = { ...next.metadata, modified: new Date().toISOString() }
    change({ book: { ...next, metadata, is_indexed: false }, section: currentSection, index: currentIndex })
  }

  function update(patch: Partial<ChapterItem>) {
    if (section === 'copyright') {
      if (patch.content !== undefined) edit({ ...book, copyright: patch.content })
    } else {
      const chapters = book[section].slice()
      chapters[index] = { ...chapters[index], ...patch }
      edit({ ...book, [section]: chapters })
    }
  }

  function select(next: Section, i: number) {
    if (next !== section || i !== index) change({ book, section: next, index: i })
    setPanel(null)
  }

  function add(key: Exclude<Section, 'copyright'>, type: string) {
    const items = book[key]
    const title = nextChapterTitle(items.map(item => item.title), type) || (type === 'Chapter' ? `Chapter ${items.length + 1}` : type)
    const item = { id: newChapterID(), title, type, content: '<p></p>' }
    edit({ ...book, [key]: [...items, item] }, key, items.length)
    setPanel(null)
  }

  return (
    <div className={`mobile-workspace${panel ? ' panel-open' : ''}`}>
      <nav className="mobile-chapters" aria-label="Book navigation">
        <div className="mobile-bar">
          <button onClick={() => void leave()}>‹ Library</button>
          <button className="mobile-done" onClick={() => setPanel(null)}>Done</button>
        </div>
        <div className="mobile-contents">
          {panel === 'details' ? (
            <BookForm initial={book.metadata} cancel={() => setPanel('chapters')} commit={(title, author) => {
              edit({ ...book, metadata: { ...book.metadata, title, author } })
              setPanel('chapters')
            }} />
          ) : (
            <>
              <button className="mobile-details" onClick={() => setPanel('details')}>
                <strong>{book.metadata.title || 'Untitled'}</strong><span>Book details ›</span>
              </button>
              <button className="mobile-chapter" aria-current={section === 'copyright'} onClick={() => select('copyright', 0)}>Copyright Page</button>
              {sections.map(([key, label, type]) => (
                <section key={key}>
                  <div className="mobile-section">
                    <h2 className="sgw-slabel">{label}</h2>
                    <button aria-label={`Add ${label}`} onClick={() => add(key, type)}>+ {type === 'Chapter' ? 'Chapter' : 'Add'}</button>
                  </div>
                  {book[key].map((item, i) => (
                    <button key={item.id} className="mobile-chapter" aria-current={section === key && index === i} onClick={() => select(key, i)}>
                      {item.title || 'Untitled'}
                    </button>
                  ))}
                </section>
              ))}
            </>
          )}
        </div>
      </nav>
      <section className="mobile-editor" aria-label="Editor">
        <header className="mobile-bar">
          <button className="mobile-open-chapters" onClick={() => setPanel('chapters')}>Chapters</button>
          <button className="mobile-save" onClick={() => void flush()}>
            <strong>{book.metadata.title || 'Untitled'}</strong><span role="status">{status}</span>
          </button>
          <button disabled={exporting} onClick={() => void share()}>{exporting ? 'Exporting…' : 'Export'}</button>
        </header>
        {status === 'Retry save' && <p role="alert">Not saved. Check available storage, then retry or export a copy.</p>}
        {error && <p role="alert">{error} <button onClick={() => setError('')}>Dismiss</button></p>}
        <ChapterEditor key={`${section}:${index}`} chapter={chapter} copyright={section === 'copyright'} update={update} />
      </section>
    </div>
  )
}
