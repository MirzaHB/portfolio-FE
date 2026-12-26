import type { Editor } from '@tiptap/core';

/** Something the / menu can insert, or the block menu can turn a block into. */
export interface Block {
  id: string;
  label: string;
  /** What to type to get the same thing without the menu. */
  shortcut?: string;
  keywords: string;
  glyph: string;
  run: (editor: Editor) => void;
  /** Set when an existing block of text can be converted to this. */
  convertible?: boolean;
}

export const BLOCKS: Block[] = [
  { id: 'text', label: 'Text', glyph: 'T', keywords: 'paragraph plain body', convertible: true,
    run: e => e.chain().focus().clearNodes().run() },
  { id: 'h1', label: 'Heading 1', glyph: 'H1', shortcut: '#', keywords: 'title big h1', convertible: true,
    run: e => e.chain().focus().clearNodes().setHeading({ level: 1 }).run() },
  { id: 'h2', label: 'Heading 2', glyph: 'H2', shortcut: '##', keywords: 'section h2', convertible: true,
    run: e => e.chain().focus().clearNodes().setHeading({ level: 2 }).run() },
  { id: 'h3', label: 'Heading 3', glyph: 'H3', shortcut: '###', keywords: 'subsection small h3', convertible: true,
    run: e => e.chain().focus().clearNodes().setHeading({ level: 3 }).run() },
  { id: 'bullets', label: 'Bulleted list', glyph: '•', shortcut: '-', keywords: 'unordered ul points', convertible: true,
    run: e => e.chain().focus().clearNodes().toggleBulletList().run() },
  { id: 'numbers', label: 'Numbered list', glyph: '1.', shortcut: '1.', keywords: 'ordered ol steps', convertible: true,
    run: e => e.chain().focus().clearNodes().toggleOrderedList().run() },
  { id: 'todo', label: 'To-do list', glyph: '☑', shortcut: '[ ]', keywords: 'task checkbox check', convertible: true,
    run: e => e.chain().focus().clearNodes().toggleTaskList().run() },
  { id: 'quote', label: 'Quote', glyph: '”', shortcut: '>', keywords: 'blockquote citation', convertible: true,
    run: e => e.chain().focus().clearNodes().setBlockquote().run() },
  { id: 'code', label: 'Code block', glyph: '{}', shortcut: '```', keywords: 'snippet pre program', convertible: true,
    run: e => e.chain().focus().clearNodes().setCodeBlock().run() },
  { id: 'divider', label: 'Divider', glyph: '—', shortcut: '---', keywords: 'line rule hr separator',
    run: e => e.chain().focus().setHorizontalRule().run() },
  { id: 'table', label: 'Table', glyph: '⊞', keywords: 'grid rows columns',
    run: e => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
];

export const filterBlocks = (blocks: Block[], query: string): Block[] => {
  const q = query.trim().toLowerCase();
  if (!q) return blocks;
  const starts = blocks.filter(b => b.label.toLowerCase().startsWith(q));
  const rest = blocks.filter(b => !starts.includes(b) && `${b.label} ${b.keywords}`.toLowerCase().includes(q));
  return [...starts, ...rest];
};
