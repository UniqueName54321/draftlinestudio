import { openDB, type DBSchema } from 'idb'
import type { BookData, Section } from '../types/draftline'
import type { MobileProject } from './archive'

export interface Draft {
  book: BookData
  section: Section
  index: number
}

export interface LibraryEntry {
  id: number
  title: string
  author: string
  chapters: number
  updated: number
}

// Images, history and other desktop-only members never change on mobile.
// Don't clone them into every autosave, or load manuscripts to list titles.
type Extras = Omit<MobileProject, 'book'>
interface Library extends DBSchema {
  titles: { key: number; value: LibraryEntry }
  drafts: { key: number; value: Draft }
  extras: { key: number; value: Extras }
}

const library = openDB<Library>('draftline', 1, {
  upgrade(db) {
    db.createObjectStore('titles', { keyPath: 'id' })
    db.createObjectStore('drafts', { autoIncrement: true })
    db.createObjectStore('extras')
  },
})

function describe(id: number, { metadata, body }: BookData): LibraryEntry {
  return { id, title: metadata.title, author: metadata.author, chapters: body.length, updated: Date.now() }
}

export async function listBooks() {
  const entries = await (await library).getAll('titles')
  return entries.sort((a, b) => b.updated - a.updated)
}

export async function createDraft({ book, ...extras }: MobileProject) {
  const section = (['body', 'front_matter', 'back_matter'] as const).find(key => book[key].length) ?? 'copyright'
  const draft = { book, section, index: 0 } satisfies Draft
  const tx = (await library).transaction(['titles', 'drafts', 'extras'], 'readwrite')
  const id = await tx.objectStore('drafts').add(draft)
  await Promise.all([
    tx.objectStore('titles').add(describe(id, book)),
    tx.objectStore('extras').add(extras, id),
    tx.done,
  ])
  return { id, draft }
}

export async function openDraft(id: number) {
  const draft = await (await library).get('drafts', id)
  if (!draft) throw new Error('This book is no longer in the library.')
  return { id, draft }
}

export async function saveDraft(id: number, draft: Draft) {
  const tx = (await library).transaction(['titles', 'drafts'], 'readwrite')
  await Promise.all([
    tx.objectStore('drafts').put(draft, id),
    tx.objectStore('titles').put(describe(id, draft.book)),
    tx.done,
  ])
}

export async function projectForExport(id: number, book: BookData): Promise<MobileProject> {
  const extras = await (await library).get('extras', id)
  if (!extras) throw new Error('The original project data could not be read. No file was exported.')
  return { ...extras, book }
}

export async function deleteDraft(id: number) {
  const tx = (await library).transaction(['titles', 'drafts', 'extras'], 'readwrite')
  await Promise.all([
    tx.objectStore('titles').delete(id),
    tx.objectStore('drafts').delete(id),
    tx.objectStore('extras').delete(id),
    tx.done,
  ])
}
