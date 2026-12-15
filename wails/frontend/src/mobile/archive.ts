import { deflateSync, inflateSync, Zip, type ZipInputFile } from 'fflate'
import { version as appVersion } from '../../package.json'
import { newChapterID } from '../store/chapters'
import type { BookData, ChapterItem } from '../types/draftline'

const MiB = 1024 * 1024
// A WebView has to hold the archive, the editor and the export/share buffers.
export const MAX_ARCHIVE_BYTES = 64 * MiB
const MAX_EXPANDED_BYTES = 96 * MiB
const MAX_ENTRIES = 10_000
const MAX_CHAPTERS = 5_000
const sections = ['front_matter', 'body', 'back_matter'] as const
const version = '2.2'
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

type Fields = Record<string, unknown>

interface Member<T extends ArrayBufferLike = ArrayBuffer> {
  compression: number
  size: number
  crc: number
  data: Uint8Array<T>
}

// Keep desktop-only members as bytes, not a partial interpretation of them.
// IDs, not positions, tie additional manifest fields to chapters across edits.
export interface MobileProject {
  book: BookData
  manifest: Fields
  references: ReadonlyMap<string, Fields>
  files: ReadonlyMap<string, Member>
}

export function newProject(title: string, author: string): MobileProject {
  const now = new Date().toISOString()
  const random = crypto.getRandomValues(new Uint8Array(16))
  const metadata = {
    title: title.trim() || 'Untitled', author, created: now, modified: now,
    isbn: '', publisher: '', book_id: 'bk-' + Array.from(random, byte => byte.toString(16).padStart(2, '0')).join(''),
  }
  return {
    book: {
      version, metadata, copyright: '', front_matter: [], back_matter: [],
      body: [{ id: newChapterID(), title: 'Chapter 1', type: 'Chapter', content: '<p></p>' }],
    },
    manifest: {}, references: new Map(), files: new Map(),
  }
}

function text(data: Uint8Array, name: string): string {
  try {
    return decoder.decode(data)
  } catch {
    throw new Error(`Invalid UTF-8 in ${name}.`)
  }
}

function object(value: unknown, name: string): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid ${name}.`)
  return value as Fields
}

function json(data: Uint8Array, name: string): Fields {
  const source = text(data, name)
  try {
    return object(JSON.parse(source), name)
  } catch {
    throw new Error(`Invalid project data in ${name}.`)
  }
}

function field(value: unknown, name: string, fallback = ''): string {
  if (value === undefined) return fallback
  if (typeof value !== 'string') throw new Error(`Invalid ${name} in manifest.json.`)
  return value
}

export function readProject(bytes: Uint8Array): MobileProject {
  const entries = readDirectory(bytes)
  function take(name: string) {
    const member = entries.get(name)
    if (!member) return
    // Consuming each file once rules out repeated-reference amplification.
    entries.delete(name)
    return expand(name, member)
  }
  const data = take('manifest.json')
  if (!data) throw new Error('Not a Draftline project: missing manifest.json.')
  const { version: format, metadata, front_matter, body, back_matter, chapters, ...manifest } = json(data, 'manifest.json')
  const legacy = format === '1.0'
  if (!legacy && format !== '2.0' && format !== '2.1' && format !== version) {
    throw new Error('Missing or unsupported Draftline project version.')
  }
  const lists = legacy ? [undefined, chapters, undefined] : [front_matter, body, back_matter]
  const inactive = legacy ? [front_matter, body, back_matter] : [chapters]
  if (!lists.some(Array.isArray) || inactive.some(list => list !== undefined && (!Array.isArray(list) || list.length))) {
    throw new Error('Missing or conflicting chapter lists in manifest.json.')
  }
  let count = 0
  for (const list of lists) {
    if (list === undefined) continue
    if (!Array.isArray(list)) throw new Error('Invalid chapter list in manifest.json.')
    count += list.length
  }
  if (count > MAX_CHAPTERS) throw new Error('Too many chapters in manifest.json.')

  const copyright = take('copyright.html')
  const meta: Fields = metadata === undefined ? {} : object(metadata, 'metadata in manifest.json')
  const book: BookData = {
    version, metadata: {
      ...meta, title: field(meta.title, 'title'), author: field(meta.author, 'author'),
      isbn: field(meta.isbn, 'ISBN'), publisher: field(meta.publisher, 'publisher'),
      created: field(meta.created, 'creation date'), modified: field(meta.modified, 'modification date'),
    },
    copyright: copyright ? text(copyright, 'copyright.html') : '',
    front_matter: [], body: [], back_matter: [],
  }
  if (manifest.is_indexed !== undefined) {
    if (typeof manifest.is_indexed !== 'boolean') throw new Error('Invalid indexing status in manifest.json.')
    book.is_indexed = manifest.is_indexed
  }
  if (manifest.last_indexed !== undefined) book.last_indexed = field(manifest.last_indexed, 'index date')
  const references = new Map<string, Fields>()
  for (const [index, section] of sections.entries()) {
    const list = lists[index] as unknown[] | undefined
    for (const entry of list ?? []) {
      const ref = object(entry, 'chapter in manifest.json')
      const title = field(ref.title, 'chapter title')
      const file = field(ref.file, 'chapter file')
      const content = take(file)
      if (!content || !file.endsWith('.html') || /^(editions|history)\//.test(file)) {
        throw new Error(`Missing, repeated or invalid file for “${title}”: ${file || '(no file)'}.`)
      }
      const original = field(ref.id, 'chapter ID').trim()
      const id = original && !references.has(original) ? original : newChapterID()
      const chapter: ChapterItem = { id, title, type: field(ref.type, 'chapter type', 'Chapter'), content: text(content, file) }
      if (ref.subtitle !== undefined) chapter.subtitle = field(ref.subtitle, 'chapter subtitle')
      book[section].push(chapter)
      if (legacy) delete ref.file // migrate chapters/ to body/ on export
      references.set(id, ref)
    }
  }
  // Verify even opaque members once, but store only their compressed bytes.
  // Copy the exact ranges so IndexedDB never gets a second, stale manuscript.
  const files = new Map<string, Member>()
  for (const [name, member] of entries) {
    const record = expand(name, member)
    if ((name === 'planner.json' || name === 'editions/index.json') && json(record, name).version !== 1) {
      throw new Error(`Unsupported version of ${name}.`)
    }
    files.set(name, { ...member, data: new Uint8Array(member.data) })
  }
  return { book, manifest, references, files }
}

export function writeProject({ book, manifest, references, files }: MobileProject): Uint8Array<ArrayBuffer> {
  // Go recomputes this optional cache on open. Never export a stale count.
  const { word_count, ...metadata } = book.metadata
  const output: Fields = { ...manifest, version, app_version: appVersion, metadata }
  if (book.is_indexed === false) {
    // Keep analysis.json (which includes author decisions), not its freshness.
    output.is_indexed = false
    delete output.last_indexed
  }
  const chunks: Uint8Array[] = []
  let length = 0
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    length += chunk.length
    checkArchiveSize(length)
    chunks.push(chunk)
  })
  const members = new Set<string>()
  let total = 0
  function add(name: string, member: Member) {
    if (members.has(name)) throw new Error(`Duplicate project file: ${name}.`)
    members.add(name)
    if (members.size > MAX_ENTRIES) throw new Error('Too many files in the project.')
    total += member.size
    checkSize(name, member.size, total)
    // ZipInputFile takes already-compressed chunks. A cover or a frozen
    // manuscript passes through without another inflate/deflate cycle.
    const { data, ...header } = member
    const stream: ZipInputFile = { filename: name, ...header }
    zip.add(stream)
    stream.ondata!(null, data, true)
  }
  function addText(name: string, source: string) {
    const bytes = encoder.encode(source)
    const size = bytes.length
    checkSize(name, size, total + size)
    const packed = deflateSync(bytes, { level: 3 })
    // Don't produce a file desktop refuses under its compression-ratio rule.
    const store = packed.length >= size || unsafeCompression(size, packed.length)
    add(name, { compression: store ? 0 : 8, data: store ? bytes : packed, size, crc: crc32(bytes) })
  }
  for (const [name, member] of files) add(name, member)
  addText('copyright.html', book.copyright)
  const reserved = new Set<string>()
  for (const ref of references.values()) if (typeof ref.file === 'string') reserved.add(ref.file)
  const ids = new Set<string>()
  for (const section of sections) {
    let slot = 0
    output[section] = book[section].map(({ id, title, subtitle, type, content }) => {
      if (!id?.trim() || ids.has(id)) throw new Error(`Missing or duplicate chapter ID for “${title}”.`)
      ids.add(id)
      if (ids.size > MAX_CHAPTERS) throw new Error('Too many chapters in the project.')
      const ref = references.get(id)
      let file = typeof ref?.file === 'string' ? ref.file : ''
      if (!file) {
        do {
          file = `${section}/${String(slot++).padStart(3, '0')}.html`
        } while (reserved.has(file) || members.has(file))
      }
      addText(file, content)
      return { ...ref, id, title, subtitle, type, file }
    })
  }
  addText('manifest.json', JSON.stringify(output))
  zip.end()
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

function checkArchiveSize(size: number) {
  if (size > MAX_ARCHIVE_BYTES) throw new Error('This project exceeds the 64 MB mobile file limit.')
}

function checkSize(name: string, size: number, total: number) {
  if (size > (name === 'manifest.json' ? 4 : 50) * MiB) throw new Error(`Project file too large: ${name}.`)
  if (total > MAX_EXPANDED_BYTES) throw new Error('This project expands beyond the 96 MB mobile limit.')
}

function unsafeCompression(size: number, packed: number) {
  return size > MiB && Math.floor(size / packed) > 200
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)
  return n
})

function crc32(data: Uint8Array): number {
  let crc = -1
  for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255]
  return ~crc >>> 0
}

function invalid(): never {
  throw new Error('Invalid or damaged Draftline ZIP archive.')
}

// unzipSync does not expose CRCs, detect duplicates or report excess output
// beyond a declared size. Read the ZIP32 directory and bound each inflate
// separately. Go writes data descriptors, so sizes come from the directory.
function readDirectory(bytes: Uint8Array) {
  checkArchiveSize(bytes.length)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at: number) => view.getUint16(at, true)
  const u32 = (at: number) => view.getUint32(at, true)
  let end = bytes.length - 22
  const floor = Math.max(0, end - 65535)
  while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--
  if (end < floor || u32(end + 4) !== 0 || u16(end + 8) !== u16(end + 10)) invalid()
  const count = u16(end + 10)
  if (count > MAX_ENTRIES) throw new Error('Too many files in the project.')
  const directory = u32(end + 16)
  if (directory + u32(end + 12) !== end) invalid()
  const files = new Map<string, Member<ArrayBufferLike>>()
  let total = 0
  let packedTotal = 0
  let at = directory
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || u32(at) !== 0x02014b50) invalid()
    const flags = u16(at + 8)
    const method = u16(at + 10)
    const crc = u32(at + 16)
    const packed = u32(at + 20)
    const size = u32(at + 24)
    const length = u16(at + 28)
    const local = u32(at + 42)
    const next = at + 46 + length + u16(at + 30) + u16(at + 32)
    if (next > end || local + 30 > directory || u32(local) !== 0x04034b50) invalid()
    const name = text(bytes.subarray(at + 46, at + 46 + length), 'file name')
    if (!name || name === '__proto__' || /[\\:\0]|^\/|\/\/|(^|\/)\.{1,2}(\/|$)/.test(name)) invalid()
    if (files.has(name)) throw new Error(`Duplicate project file: ${name}.`)
    if (flags & ~0x080e || (method !== 0 && method !== 8)) throw new Error(`Unsupported ZIP encoding for ${name}.`)
    const start = local + 30 + length + u16(local + 28)
    if (start + packed > directory || u16(local + 6) !== flags || u16(local + 8) !== method ||
        u16(local + 26) !== length || text(bytes.subarray(local + 30, local + 30 + length), 'file name') !== name) invalid()
    let sizes = local + 14
    if (flags & 8) {
      sizes = start + packed
      if (u32(sizes) === 0x08074b50) sizes += 4
      if (sizes + 12 > directory) invalid()
    }
    if (u32(sizes) !== crc || u32(sizes + 4) !== packed || u32(sizes + 8) !== size) invalid()
    packedTotal += packed
    if (packedTotal > directory) invalid()
    total += size
    checkSize(name, size, total)
    if (unsafeCompression(size, packed)) throw new Error(`Unsafe compression ratio in ${name}.`)
    if (method === 0 ? size !== packed : !packed) invalid()
    files.set(name, { data: bytes.subarray(start, start + packed), compression: method, size, crc })
    at = next
  }
  if (at !== end) invalid()
  return files
}

function expand(name: string, member: Member<ArrayBufferLike>): Uint8Array {
  const { data, compression, size, crc } = member
  let content = data
  if (compression === 8) {
    try {
      // One extra byte distinguishes a false size from an exact fit.
      content = inflateSync(data, { out: new Uint8Array(size + 1) })
    } catch {
      throw new Error(`Cannot decompress ${name}.`)
    }
  }
  if (content.length !== size || crc32(content) !== crc) throw new Error(`Corrupt project file: ${name}.`)
  return content
}
