import { EditorContent, useEditor } from '@tiptap/react'
import ChapterFindReplaceBar from '../components/editor/ChapterFindReplaceBar'
import { manuscriptExtensions } from '../components/editor/manuscriptExtensions'
import Toolbar from '../components/editor/Toolbar'
import { ChapterSearch } from '../extensions/ChapterSearch'
import type { ChapterItem } from '../types/draftline'

interface Props {
  chapter: ChapterItem
  copyright: boolean
  update: (patch: Partial<ChapterItem>) => void
}

// Mounted per chapter: undo must never restore text from a different chapter.
export default function ChapterEditor({ chapter, copyright, update }: Props) {
  const editor = useEditor({
    extensions: [...manuscriptExtensions, ChapterSearch],
    content: chapter.content,
    editorProps: { attributes: { 'aria-label': 'Manuscript', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' } },
    onUpdate: ({ editor }) => update({ content: editor.getHTML() }),
  })
  const words = editor?.storage.characterCount.words() ?? 0

  return (
    <>
      <div className="mobile-tools">
        <div className="mobile-format" onMouseDown={e => {
          if ((e.target as HTMLElement).closest('button')) e.preventDefault()
        }}>
          <Toolbar editor={editor} />
          <button className="toolbar-btn" disabled={!editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()}>Undo</button>
          <button className="toolbar-btn" disabled={!editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()}>Redo</button>
        </div>
        <ChapterFindReplaceBar editor={editor} showTrigger />
      </div>
      <div className="editor-scroll">
        <div className="editor-content-wrapper">
          <div className="editor-page-header">
            {copyright ? <h1 className="editor-page-chapter-name">Copyright Page</h1> : (
              <>
                <input className="editor-page-chapter-name-input" aria-label="Chapter title" placeholder="Untitled" value={chapter.title} onChange={e => update({ title: e.target.value })} />
                <input className="editor-page-chapter-subtitle-input" aria-label="Chapter subtitle" placeholder="Add a subtitle" value={chapter.subtitle ?? ''} onChange={e => update({ subtitle: e.target.value })} />
              </>
            )}
          </div>
          <div className="editor-page-body"><EditorContent editor={editor} /></div>
        </div>
      </div>
      <div className="mobile-count">{words.toLocaleString()} {words === 1 ? 'word' : 'words'} in this section</div>
    </>
  )
}
