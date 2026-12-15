import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { newProject, readProject, writeProject } from './archive'

function archive(manifest: unknown, files: Record<string, Uint8Array> = {}) {
  return zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest)), ...files })
}

const chapter = { title: 'A river', file: 'body/000.html', type: 'Chapter' }
const source = { version: '2.2', body: [chapter] }

describe('mobile Draftline projects', () => {
  it('creates a desktop manuscript with a stable book and first chapter identity', () => {
    const project = newProject('The key', 'B. Writer')
    const bytes = writeProject(project)
    const reopened = readProject(bytes).book
    expect(reopened.metadata).toMatchObject({ title: 'The key', author: 'B. Writer', book_id: expect.stringMatching(/^bk-[a-f0-9]{32}$/) })
    expect(reopened.body).toEqual([{ id: expect.stringMatching(/^ch-/), type: 'Chapter', title: 'Chapter 1', content: '<p></p>' }])
    expect(reopened).toEqual(project.book)
    expect(strFromU8(unzipSync(bytes)['body/000.html'])).toBe('<p></p>')
  })

  it('keeps sidecars, frozen text, art, metadata and chapter extensions across library edits', () => {
    const assets = {
      'planner.json': strToU8('{ "version": 1, "cards": [{"name":"Morning"}] }'),
      'editions/index.json': strToU8('{"version":1,"editions":[]}'),
      'editions/snapshots/s/body/000.html': strToU8('<p>Published</p>'),
      'editions/e/cover.png': new Uint8Array([0, 255, 128, 0, 1]),
      'history/old.html': strToU8('<p>Before</p>'),
      'story_bible.json': strToU8('{"characters":[{"name":"May"}]}'),
      'analysis.json': strToU8('{"manual":{"accepted":[1]}}'),
      'extension/custom.bin': new Uint8Array([0, 8, 9]),
      'body/001.html': strToU8('Not part of the current draft'),
    }
    const original = archive({
      version: '2.2', metadata: { title: 'Rain', book_id: 'bk-original', imprint: 'Hôtel', word_count: 900 },
      writing_goals: { target_word_count: 12000 }, custom: { key: 'value' },
      is_indexed: true, last_indexed: '2026-05-01T06:00:00Z',
      front_matter: [{ id: 'f', file: 'front_matter/000.html', title: 'First', type: 'Preface' }],
      body: [{ ...chapter, id: 'b', subtitle: 'One', color: 'blue' }],
      back_matter: [{ id: 'e', file: 'back_matter/000.html', title: 'Last', type: 'Epilogue' }],
    }, {
      ...assets, 'copyright.html': strToU8('© Original'), 'front_matter/000.html': strToU8('Front'),
      'body/000.html': strToU8('Before'), 'back_matter/000.html': strToU8('Back'),
    })
    const project = structuredClone(readProject(original))
    expect(project.book.copyright).toBe('© Original')
    expect(project.book.is_indexed).toBe(true)
    const book = {
      ...project.book, copyright: '© New', is_indexed: false,
      metadata: { ...project.book.metadata, title: 'Sun', author: 'A.', modified: '2026-05-04T06:00:00Z' },
      body: [
        { id: 'new', title: 'Arrival', type: 'Scene', content: '<p>New</p>' },
        { ...project.book.body[0], title: 'Flood', content: '<p>河</p>' },
      ],
    }
    const bytes = writeProject({ ...project, book })
    const files = unzipSync(bytes)
    for (const [name, data] of Object.entries(assets)) expect(files[name]).toEqual(data)
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    expect(manifest).toMatchObject({
      version: '2.2', writing_goals: { target_word_count: 12000 }, custom: { key: 'value' },
      metadata: { title: 'Sun', author: 'A.', modified: book.metadata.modified, book_id: 'bk-original', imprint: 'Hôtel' },
    })
    expect(manifest.metadata.word_count).not.toBe(900)
    expect(manifest.is_indexed).toBe(false)
    expect(manifest.last_indexed).toBeUndefined()
    expect(manifest.body[1]).toMatchObject({ id: 'b', subtitle: 'One', color: 'blue', title: 'Flood' })
    expect(manifest.body[0].color).toBeUndefined()
    expect(strFromU8(files[manifest.body[0].file])).toBe('<p>New</p>')
    expect(strFromU8(files[manifest.body[1].file])).toBe('<p>河</p>')
    const reopened = readProject(bytes).book
    expect(reopened.copyright).toBe('© New')
    expect(reopened.front_matter[0].content).toBe('Front')
    expect(reopened.back_matter[0].content).toBe('Back')
    expect(reopened.body).toEqual(book.body)
  })

  it('migrates v1 chapters, including empty text, without retaining stale chapter copies', () => {
    const project = readProject(archive({
      version: '1.0', chapters: [{ title: 'Old', file: 'chapters/001.html' }],
    }, { 'chapters/001.html': new Uint8Array() }))
    const bytes = writeProject(project)
    const files = unzipSync(bytes)
    expect(files['chapters/001.html']).toBeUndefined()
    expect(JSON.parse(strFromU8(files['manifest.json'])).chapters).toBeUndefined()
    const { body } = readProject(bytes).book
    expect(body).toEqual([{ id: project.book.body[0].id, title: 'Old', type: 'Chapter', content: '' }])
  })

  it('assigns durable IDs to old chapters but refuses duplicate IDs introduced by edits', () => {
    const project = readProject(archive({ version: '2.0', body: [
      { ...chapter, id: 'same' }, { ...chapter, id: 'same', file: 'body/001.html' },
    ] }, { 'body/000.html': strToU8('a'), 'body/001.html': strToU8('b') }))
    expect(project.book.body[0].id).toBe('same')
    expect(project.book.body[1].id).not.toBe('same')
    expect(readProject(writeProject(project)).book.body).toEqual(project.book.body)
    project.book.body[1].id = 'same'
    expect(() => writeProject(project)).toThrow(/duplicate chapter ID/i)
  })
})

describe('damaged or ambiguous imports', () => {
  it('refuses bad manifests and unresolved chapters instead of opening an empty draft', () => {
    expect(() => readProject(new Uint8Array([1, 2, 3]))).toThrow(/ZIP/)
    expect(() => readProject(zipSync({ 'other.json': strToU8('{}') }))).toThrow(/manifest/)
    expect(() => readProject(zipSync({ 'manifest.json': strToU8('{') }))).toThrow(/manifest/)
    expect(() => readProject(archive({ version: '9.0', body: [] }))).toThrow(/version/)
    expect(() => readProject(archive({ version: '2.2', body: {} }))).toThrow(/chapter/i)
    expect(() => readProject(archive(source))).toThrow(/A river.*body\/000.html/)
    expect(() => readProject(archive(source, { 'body/000.html': new Uint8Array([0xff]) }))).toThrow(/UTF-8/)
    expect(() => readProject(archive({ version: '2.2', body: [] }, { 'copyright.html': new Uint8Array([0xff]) }))).toThrow(/copyright/)
  })

  it('refuses repeated references, archive traversal and unsupported author records', () => {
    expect(() => readProject(archive({ ...source, body: [chapter, chapter] }, { 'body/000.html': strToU8('a') }))).toThrow(/repeated/)
    expect(() => readProject(archive({ ...source, body: Array(5001).fill(chapter) }))).toThrow(/too many chapters/i)
    const empty = { version: '2.1', body: [] }
    expect(() => readProject(archive(empty, { '../notes': strToU8('a') }))).toThrow(/ZIP/)
    expect(() => readProject(archive(empty, { 'planner.json': strToU8('!') }))).toThrow(/planner/)
    expect(() => readProject(archive(empty, { 'editions/index.json': strToU8('{"version":2}') }))).toThrow(/editions/)
  })

  it('checks the CRC even of binary members the editor never displays', () => {
    const bytes = zipSync({
      'art.png': new Uint8Array([10, 20, 30]),
      'manifest.json': strToU8('{"version":"2.2","body":[]}'),
    }, { level: 0 })
    bytes[30 + 'art.png'.length] ^= 1
    expect(() => readProject(bytes)).toThrow(/art.png/)
  })

  it('checks the declared allocation before inflating and rejects truncated deflate output', () => {
    const bytes = archive({ version: '2.2', body: [] })
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const directory = header.getUint32(bytes.length - 6, true)
    for (const size of [0x7fffffff, 1]) {
      header.setUint32(22, size, true)
      header.setUint32(directory + 24, size, true)
      expect(() => readProject(bytes)).toThrow(/manifest.json/)
    }
  })
})
