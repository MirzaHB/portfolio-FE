import { mergeAttributes, Extension, Node, type AnyExtension, type Editor, type Range } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Heading from '@tiptap/extension-heading';
import Code from '@tiptap/extension-code';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableCell, TableHeader, TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';
import type { Block } from './blocks';

// Same class names as the published page (common/Markdown.tsx), so both are
// styled by the same rules and can't drift apart.
const StyledHeading = Heading.extend({
  renderHTML({ node, HTMLAttributes }) {
    return [`h${node.attrs.level}`, mergeAttributes(HTMLAttributes, { class: `markdown-h${node.attrs.level}` }), 0];
  },
});

// Markdown the editor can't edit (footnotes, HTML blocks), kept exactly as written.
const rawNode = (name: 'rawBlock' | 'rawInline', tag: 'pre' | 'code') =>
  Node.create({
    name,
    group: name === 'rawBlock' ? 'block' : 'inline',
    inline: name === 'rawInline',
    atom: true,
    addAttributes: () => ({
      source: { default: '', parseHTML: el => el.getAttribute('data-raw'), renderHTML: attrs => ({ 'data-raw': attrs.source }) },
    }),
    parseHTML: () => [{ tag: `${tag}[data-raw]`, priority: 100 }],
    renderHTML: ({ node, HTMLAttributes }) =>
      [tag, mergeAttributes(HTMLAttributes, { class: 'raw-markdown', title: 'Kept as written' }), node.attrs.source],
  });
const RawBlock = rawNode('rawBlock', 'pre');
const RawInline = rawNode('rawInline', 'code');

export type ResolveImage = (src: string) => string;

// Photos that haven't been uploaded yet have a placeholder address in the
// document. It is swapped for a real one only on screen, and kept in data-src
// so that cutting and pasting the photo doesn't lose it.
const buildImage = (resolve: ResolveImage) =>
  Image.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        src: {
          default: null,
          parseHTML: (el: HTMLElement) => el.getAttribute('data-src') ?? el.getAttribute('src'),
          renderHTML: (attrs: Record<string, any>) => ({ src: resolve(attrs.src ?? ''), 'data-src': attrs.src }),
        },
      };
    },
  }).configure({ HTMLAttributes: { class: 'markdown-img' } });

export interface SlashState {
  items: Block[];
  rect: DOMRect | null;
  choose: (block: Block) => void;
}

export interface SlashHandlers {
  getItems: (query: string) => Block[];
  onChange: (state: SlashState | null) => void;
  onKeyDown: (event: KeyboardEvent) => boolean;
}

const slashCommand = (handlers: SlashHandlers) =>
  Extension.create({
    name: 'slashCommand',
    addProseMirrorPlugins() {
      const show = (props: SuggestionProps<Block, Block>) =>
        handlers.onChange({
          items: props.items,
          rect: props.clientRect?.() ?? null,
          choose: block => props.command(block),
        });
      return [
        Suggestion<Block, Block>({
          editor: this.editor,
          char: '/',
          items: ({ query }) => handlers.getItems(query),
          allow: ({ editor }) => !editor.isActive('codeBlock') && !editor.isActive('code'),
          command: ({ editor, range, props }: { editor: Editor; range: Range; props: Block }) => {
            editor.chain().focus().deleteRange(range).run();
            props.run(editor);
          },
          render: () => ({
            onStart: show,
            onUpdate: show,
            onExit: () => handlers.onChange(null),
            onKeyDown: ({ event }) => handlers.onKeyDown(event),
          }),
        }),
      ];
    },
  });

/** Moves the top-level block holding the cursor past its neighbour. */
export const moveBlock = (editor: Editor, direction: -1 | 1): boolean => {
  const { state } = editor;
  const { $from } = state.selection;
  const index = $from.index(0);
  const other = index + direction;
  if (other < 0 || other >= state.doc.childCount) return false;

  let start = 0;
  for (let i = 0; i < index; i++) start += state.doc.child(i).nodeSize;
  const node = state.doc.child(index);
  const target = direction < 0
    ? start - state.doc.child(other).nodeSize
    : start + state.doc.child(other).nodeSize;
  const offset = state.selection.from - start;

  const tr = state.tr.delete(start, start + node.nodeSize).insert(target, node);
  editor.view.dispatch(tr);
  if (node.isTextblock || !node.isAtom) editor.commands.setTextSelection(target + offset);
  else editor.commands.setNodeSelection(target);
  editor.commands.scrollIntoView();
  return true;
};

const MoveBlocks = Extension.create({
  name: 'moveBlocks',
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-ArrowUp': () => moveBlock(this.editor, -1),
      'Mod-Shift-ArrowDown': () => moveBlock(this.editor, 1),
    };
  },
});

// Whether a list was written with blank lines between its items, which spaces
// it out on the page. Only carried through, so that saving doesn't change it.
const ListSpacing = Extension.create({
  name: 'listSpacing',
  addGlobalAttributes: () => [
    { types: ['listItem', 'taskItem'], attributes: { loose: { default: false, rendered: false } } },
  ],
});

interface Options {
  placeholder: string;
  resolveImage: ResolveImage;
  slash?: SlashHandlers;
}

export const buildExtensions = ({ placeholder, resolveImage, slash }: Options): AnyExtension[] => [
  StarterKit.configure({
    heading: false,
    code: false,
    paragraph: { HTMLAttributes: { class: 'markdown-p' } },
    // Markdown has no underline, so it would be lost on save.
    underline: false,
    blockquote: { HTMLAttributes: { class: 'markdown-blockquote' } },
    bulletList: { HTMLAttributes: { class: 'markdown-ul' } },
    orderedList: { HTMLAttributes: { class: 'markdown-ol' } },
    listItem: { HTMLAttributes: { class: 'markdown-li' } },
    codeBlock: { HTMLAttributes: { class: 'markdown-pre' } },
    link: { openOnClick: false, defaultProtocol: 'https', HTMLAttributes: { class: 'markdown-link' } },
    dropcursor: { width: 3, color: 'var(--accent)' },
  }),
  // Code can be bold or a link in Markdown; by default the editor would drop that.
  Code.extend({ excludes: '' }).configure({ HTMLAttributes: { class: 'markdown-code-inline' } }),
  RawBlock,
  RawInline,
  StyledHeading,
  buildImage(resolveImage),
  TaskList.configure({ HTMLAttributes: { class: 'markdown-ul contains-task-list' } }),
  TaskItem.configure({ nested: true, HTMLAttributes: { class: 'markdown-li task-list-item' } }),
  TableKit.configure({
    table: { HTMLAttributes: { class: 'markdown-table' } },
    tableHeader: false,
    tableCell: false,
  }),
  // Markdown cells hold one line of text, so lists and photos can't go in them.
  TableHeader.extend({ content: 'paragraph' }).configure({ HTMLAttributes: { class: 'markdown-th' } }),
  TableCell.extend({ content: 'paragraph' }).configure({ HTMLAttributes: { class: 'markdown-td' } }),
  Placeholder.configure({
    placeholder: ({ node, editor }) => {
      if (node.type.name === 'heading') return `Heading ${node.attrs.level}`;
      if (node.type.name !== 'paragraph') return '';
      return editor.isEmpty ? placeholder : 'Press / for blocks';
    },
  }),
  MoveBlocks,
  ListSpacing,
  ...(slash ? [slashCommand(slash)] : []),
];
