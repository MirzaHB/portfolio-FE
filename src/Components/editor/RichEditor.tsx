import React, { useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { DragHandle } from '@tiptap/extension-drag-handle-react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { BLOCKS, filterBlocks, type Block } from './blocks';
import { buildExtensions, moveBlock, type SlashState } from './extensions';
import { parseMarkdown, serializeMarkdown } from './markdown';
import { looksLikeMarkdown } from './paste';
import BlockMenu, { type MenuItem } from './BlockMenu';
import SelectionToolbar, { isMac } from './SelectionToolbar';
import '../common/Markdown.css';
import './RichEditor.css';

export interface ImageSupport {
  /** Takes a picked, pasted or dropped file; returns the address to put in the document, or null to refuse it. */
  add: (file: File) => string | null;
  /** Turns an address from the document into one the browser can show. */
  resolve: (src: string) => string;
}

export interface RichEditorHandle {
  focusStart: () => void;
}

interface Props {
  /** Read once. To load a different document, give the component a new key. */
  initialMarkdown: string;
  onChange: (markdown: string) => void;
  label: string;
  placeholder?: string;
  images?: ImageSupport;
  ref?: React.Ref<RichEditorHandle>;
}

const HANDLE_POSITION = { placement: 'left-start' as const, strategy: 'absolute' as const };

const insertImages = (editor: Editor, files: File[], images: ImageSupport, at?: number) => {
  const nodes = files
    .map(file => ({ src: images.add(file), alt: '' }))
    .filter(attrs => attrs.src !== null)
    .map(attrs => ({ type: 'image', attrs }));
  if (nodes.length === 0) return;
  const chain = editor.chain().focus();
  if (at === undefined) chain.insertContent(nodes).run();
  else chain.insertContentAt(at, nodes).run();
};

/**
 * Keeps the handle in place while its menu is open. The lockDragHandle command
 * exists in the types, but only the extension adds it, not the React component.
 */
const setHandleLock = (editor: Editor | null, locked: boolean) => {
  editor?.commands.setMeta('lockDragHandle', locked);
};

const imageFiles = (data: DataTransfer | null): File[] =>
  Array.from(data?.files ?? []).filter(f => f.type.startsWith('image/'));

/**
 * A block editor that reads and writes Markdown. What you see while writing is
 * styled by the same CSS as the published page.
 */
const RichEditor: React.FC<Props> = ({
  initialMarkdown, onChange, label, placeholder = 'Start writing, or press / for blocks', images, ref,
}) => {
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [linking, setLinking] = useState(false);
  const [blockMenuRect, setBlockMenuRect] = useState<DOMRect | null>(null);
  const slashKeys = useRef<((event: KeyboardEvent) => boolean) | null>(null);
  const blockKeys = useRef<((event: KeyboardEvent) => boolean) | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const hovered = useRef(-1);

  // The editor is created once, so its callbacks read the latest props from here.
  const latest = useRef({ onChange, images });
  latest.current = { onChange, images };

  const extensions = useMemo(() => {
    const photo: Block = {
      id: 'photo', label: 'Photo', glyph: '▣', keywords: 'image picture upload',
      run: () => picker.current?.click(),
    };
    return buildExtensions({
      placeholder,
      resolveImage: src => latest.current.images?.resolve(src) ?? src,
      slash: {
        getItems: query => filterBlocks(latest.current.images ? [...BLOCKS, photo] : BLOCKS, query),
        onChange: setSlash,
        onKeyDown: event => slashKeys.current?.(event) ?? false,
      },
    });
    // Rebuilding extensions would recreate the editor and lose the undo history.
  }, []);

  // The same document can be written as Markdown in more than one way. Until
  // it really differs from what was loaded, report the original text, so that
  // opening a post (or undoing every change) never counts as an edit.
  const [initialContent] = useState(() => parseMarkdown(initialMarkdown));
  const original = useRef({ markdown: initialMarkdown, normalized: serializeMarkdown(initialContent) });

  const editor = useEditor({
    extensions,
    content: initialContent,
    onUpdate: ({ editor: e }) => {
      const markdown = serializeMarkdown(e.getJSON());
      const { markdown: loaded, normalized } = original.current;
      latest.current.onChange(markdown === normalized ? loaded : markdown);
    },
    onSelectionUpdate: () => setLinking(false),
    editorProps: {
      attributes: { class: 'rich-editor-body markdown-body', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label },
      handleKeyDown: (view, event) => {
        if (event.key === '/' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          openMenuAtCursor.current();
          return true;
        }
        if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
          if (view.state.selection.empty && !editorRef.current?.isActive('link')) return false;
          event.preventDefault();
          setLinking(true);
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        const e = editorRef.current;
        const data = event.clipboardData;
        if (!e || !data) return false;

        const text = data.getData('text/plain');
        const files = imageFiles(data);
        // Word and Excel put a picture of the text on the clipboard as well; prefer the text.
        if (files.length > 0 && !text.trim()) {
          if (latest.current.images) insertImages(e, files, latest.current.images);
          return true;
        }

        const html = data.getData('text/html');
        const isPlain = !html || data.types.includes('vscode-editor-data');
        if (isPlain && !e.isActive('codeBlock') && looksLikeMarkdown(text)) {
          return e.commands.insertContent(parseMarkdown(text).content ?? []);
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        const e = editorRef.current;
        const files = imageFiles(event.dataTransfer);
        if (moved || !e || files.length === 0) return false;
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        if (latest.current.images) insertImages(e, files, latest.current.images, at);
        return true;
      },
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  useImperativeHandle(ref, () => ({
    focusStart: () => {
      // The focus command waits for the next frame, and anything typed before
      // then would still go to the title. Focusing the view is immediate.
      editorRef.current?.view.focus();
      editorRef.current?.commands.focus('start');
    },
  }), []);

  const onNodeChange = useCallback(({ node, pos }: { node: ProseMirrorNode | null; pos: number }) => {
    hovered.current = node ? pos : -1;
  }, []);

  /** The block next to the handle, read from the document as it is now. */
  const hoveredBlock = () => {
    const pos = hovered.current;
    const node = pos >= 0 && pos < editor.state.doc.content.size ? editor.state.doc.nodeAt(pos) : null;
    return node && { node, pos };
  };

  const closeBlockMenu = useCallback(() => {
    setBlockMenuRect(null);
    setHandleLock(editorRef.current, false);
  }, []);

  /** Puts the selection on the block next to the handle. */
  const selectHovered = (): boolean => {
    const block = hoveredBlock();
    if (!block) return false;
    const { node, pos } = block;
    if (node.isAtom) return editor.chain().focus().setNodeSelection(pos).run();
    return editor.chain().focus().setTextSelection(pos + 1).run();
  };

  const addBelow = () => {
    const block = hoveredBlock();
    if (!block) return;
    const { node, pos } = block;
    // An empty line is already the place to insert something.
    const reuse = node.type.name === 'paragraph' && node.content.size === 0;
    const at = reuse ? pos : pos + node.nodeSize;
    const chain = editor.chain().focus();
    if (!reuse) chain.insertContentAt(at, { type: 'paragraph' });
    chain.setTextSelection(at + 1).insertContent('/').run();
  };

  const openBlockMenu = (event: React.MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!selectHovered()) return;
    setHandleLock(editor, true);
    setBlockMenuRect(rect);
  };

  /** The same menu from the keyboard, for the block holding the cursor. */
  const openMenuAtCursor = useRef(() => {});
  openMenuAtCursor.current = () => {
    const { $from, from } = editor.state.selection;
    hovered.current = $from.depth > 0 ? $from.before(1) : from;
    const { left, right, top, bottom } = editor.view.coordsAtPos(from);
    setHandleLock(editor, true);
    setBlockMenuRect(new DOMRect(left, top, right - left, bottom - top));
  };

  const blockMenuItems = (): MenuItem[] => {
    const act = (run: () => void) => () => { run(); closeBlockMenu(); };
    const block = hoveredBlock();
    if (!block) return [];
    const { node, pos } = block;
    const canConvert = node.isTextblock || ['bulletList', 'orderedList', 'taskList', 'blockquote'].includes(node.type.name);
    return [
      { id: 'up', label: 'Move up', glyph: '↑', onSelect: act(() => moveBlock(editor, -1)) },
      { id: 'down', label: 'Move down', glyph: '↓', onSelect: act(() => moveBlock(editor, 1)) },
      { id: 'duplicate', label: 'Duplicate', glyph: '⧉',
        onSelect: act(() => editor.chain().focus().insertContentAt(pos + node.nodeSize, node.toJSON()).run()) },
      { id: 'delete', label: 'Delete', glyph: '×', danger: true,
        onSelect: act(() => editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run()) },
      ...(canConvert ? BLOCKS.filter(b => b.convertible).map((b, i): MenuItem => ({
        id: b.id, label: b.label, glyph: b.glyph, shortcut: b.shortcut,
        group: i === 0 ? 'Turn into' : undefined,
        onSelect: act(() => {
          // Select the whole block, so every item of a list converts.
          editor.commands.setTextSelection({ from: pos + 1, to: pos + node.nodeSize - 1 });
          b.run(editor);
          editor.commands.setTextSelection(editor.state.selection.to);
        }),
      })) : []),
    ];
  };

  return (
    <div className="rich-editor">
      <DragHandle
        editor={editor}
        className="block-handle"
        onNodeChange={onNodeChange}
        computePositionConfig={HANDLE_POSITION}
      >
        <button type="button" tabIndex={-1} aria-label="Add a block below" title="Add a block below" data-no-push onClick={addBelow}>+</button>
        <button type="button" tabIndex={-1} aria-label="Block options" title={`Drag to move, click for options (${isMac ? '⌘' : 'Ctrl+'}/)`} data-no-push onClick={openBlockMenu}>
          <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">
            {[3, 8, 13].flatMap(y => [2, 8].map(x => <circle key={`${x}${y}`} cx={x} cy={y} r="1.4" />))}
          </svg>
        </button>
      </DragHandle>

      <SelectionToolbar editor={editor} linking={linking} setLinking={setLinking} />
      <EditorContent editor={editor} />

      {slash && (
        <BlockMenu
          label="Insert a block"
          rect={slash.rect}
          keyHandler={slashKeys}
          items={slash.items.map(b => ({ ...b, onSelect: () => slash.choose(b) }))}
        />
      )}
      {blockMenuRect && (
        <BlockMenu label="Block options" rect={blockMenuRect} keyHandler={blockKeys} items={blockMenuItems()} onClose={closeBlockMenu} />
      )}

      {images && (
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          multiple
          hidden
          aria-label="Choose photos"
          onChange={e => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            insertImages(editor, files, images);
          }}
        />
      )}
    </div>
  );
};

export default RichEditor;
