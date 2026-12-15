import { useState } from 'react'

interface Props {
  initial?: { title: string; author: string }
  busy?: boolean
  cancel: () => void
  commit: (title: string, author: string) => void
}

export default function BookForm({ initial, busy, cancel, commit }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [author, setAuthor] = useState(initial?.author ?? '')
  return (
    <form className="mobile-form" onSubmit={e => { e.preventDefault(); commit(title.trim(), author.trim()) }}>
      <h1>{initial ? 'Book details' : 'New Book'}</h1>
      <label>Title<input className="dialog-input" autoFocus required value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label>Author<input className="dialog-input" value={author} onChange={e => setAuthor(e.target.value)} /></label>
      <div className="mobile-actions">
        <button className="mobile-button" type="button" disabled={busy} onClick={cancel}>Cancel</button>
        <button className="sgw-open-btn" disabled={busy || !title.trim()}>{initial ? 'Apply' : 'Create Book'}</button>
      </div>
    </form>
  )
}
