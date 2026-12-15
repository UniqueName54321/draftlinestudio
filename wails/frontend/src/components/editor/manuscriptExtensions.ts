import StarterKit from '@tiptap/starter-kit'
import Typography from '@tiptap/extension-typography'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import FontFamily from '@tiptap/extension-font-family'
import TextAlign from '@tiptap/extension-text-align'
import { Color } from '@tiptap/extension-color'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import CharacterCount from '@tiptap/extension-character-count'
import { FontSize } from '../../extensions/FontSize'

// Keep both editors on the same HTML schema. Decorations and services
// that need the desktop process are added by RichEditor separately.
export const manuscriptExtensions = [
  StarterKit.configure({ history: { depth: 100 } }),
  // Literary punctuation, without rewriting symbols and fractions in prose.
  Typography.configure({
    copyright: false,
    trademark: false,
    servicemark: false,
    registeredTrademark: false,
    oneHalf: false,
    oneQuarter: false,
    threeQuarters: false,
    plusMinus: false,
    notEqual: false,
    laquo: false,
    raquo: false,
    multiplication: false,
    superscriptTwo: false,
    superscriptThree: false,
    leftArrow: false,
    rightArrow: false,
  }),
  Underline,
  TextStyle,
  FontFamily.configure({ types: ['textStyle'] }),
  FontSize,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Color,
  Subscript,
  Superscript,
  CharacterCount,
]
