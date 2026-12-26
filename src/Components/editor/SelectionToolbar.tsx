import React, { useEffect, useRef, useState } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';

export const isMac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

/** "example.com" -> "https://example.com"; rejects anything that isn't a web or mail link. */
export const normalizeLink = (value: string): string | null => {
  const text = value.trim();
  if (!text) return null;
  if (/^(https?:\/\/|mailto:|#|\/)/i.test(text)) return text;
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) return null;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(text)) return `mailto:${text}`;
  return `https://${text}`;
};

interface Props {
  editor: Editor;
  linking: boolean;
  setLinking: (linking: boolean) => void;
}

/** Appears over selected text, over a clicked link, or over a selected photo. */
const SelectionToolbar: React.FC<Props> = ({ editor, linking, setLinking }) => {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      link: e.isActive('link'),
      image: e.isActive('image'),
      table: e.isActive('table'),
      empty: e.state.selection.empty,
      href: (e.getAttributes('link').href as string | undefined) ?? '',
      alt: (e.getAttributes('image').alt as string | undefined) ?? '',
      from: e.state.selection.from,
    }),
  });

  const [href, setHref] = useState('');
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!linking) return;
    setHref(state.href);
    setInvalid(false);
    // The toolbar may only be appearing now, so wait for it to be placed.
    const timer = window.setTimeout(() => input.current?.select(), 30);
    return () => window.clearTimeout(timer);
    // Only when link editing starts, or it would undo what's being typed.
  }, [linking]);

  const applyLink = () => {
    if (!href.trim()) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setLinking(false);
      return;
    }
    const url = normalizeLink(href);
    if (!url) {
      setInvalid(true);
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    setLinking(false);
  };

  const mark = (name: 'bold' | 'italic' | 'strike' | 'code', label: string, keys: string, glyph: React.ReactNode) => (
    <button
      type="button"
      className="toolbar-btn"
      aria-label={label}
      aria-pressed={state[name]}
      title={`${label} (${keys})`}
      onClick={() => editor.chain().focus().toggleMark(name).run()}
    >
      {glyph}
    </button>
  );

  const command = (label: string, glyph: string, run: () => void) => (
    <button type="button" className="toolbar-btn toolbar-btn--text" onClick={run} title={label}>{glyph}</button>
  );

  let content: React.ReactNode;
  if (state.image) {
    content = (
      <>
        <input
          className="toolbar-input"
          aria-label="Photo description"
          placeholder="Describe this photo"
          value={state.alt}
          onChange={e => editor.commands.updateAttributes('image', { alt: e.target.value })}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.preventDefault();
              editor.commands.focus();
            }
          }}
        />
        {command('Remove photo', 'Remove', () => { editor.chain().focus().deleteSelection().run(); })}
      </>
    );
  } else if (linking) {
    content = (
      <>
        <input
          ref={input}
          className="toolbar-input"
          aria-label="Link address"
          aria-invalid={invalid}
          placeholder="Paste a link"
          value={href}
          onChange={e => { setHref(e.target.value); setInvalid(false); }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); applyLink(); }
            if (e.key === 'Escape') { e.preventDefault(); setLinking(false); editor.commands.focus(); }
          }}
        />
        {command('Save link', 'Save', applyLink)}
      </>
    );
  } else if (state.empty && state.link) {
    content = (
      <>
        <a className="toolbar-href" href={state.href} target="_blank" rel="noopener noreferrer">{state.href}</a>
        {command('Edit link', 'Edit', () => setLinking(true))}
        {command('Remove link', 'Remove', () => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); })}
      </>
    );
  } else if (state.empty && state.table) {
    content = (
      <>
        {command('Add a row below', '+ Row', () => { editor.chain().focus().addRowAfter().run(); })}
        {command('Add a column to the right', '+ Column', () => { editor.chain().focus().addColumnAfter().run(); })}
        {command('Delete this row', '− Row', () => { editor.chain().focus().deleteRow().run(); })}
        {command('Delete this column', '− Column', () => { editor.chain().focus().deleteColumn().run(); })}
        {command('Delete the table', 'Delete', () => { editor.chain().focus().deleteTable().run(); })}
      </>
    );
  } else {
    content = (
      <>
        {mark('bold', 'Bold', `${MOD}B`, <strong>B</strong>)}
        {mark('italic', 'Italic', `${MOD}I`, <em>i</em>)}
        {mark('strike', 'Strikethrough', isMac ? '⌘⇧S' : 'Ctrl+Shift+S', <s>S</s>)}
        {mark('code', 'Inline code', `${MOD}E`, <code>{'<>'}</code>)}
        <button
          type="button"
          className="toolbar-btn toolbar-btn--text"
          aria-pressed={state.link}
          title={`Link (${MOD}K)`}
          onClick={() => setLinking(true)}
        >
          Link
        </button>
      </>
    );
  }

  return (
    <BubbleMenu
      editor={editor}
      className="selection-toolbar"
      data-no-push
      updateDelay={80}
      options={{ placement: 'top', offset: 8, flip: true, shift: { padding: 8 } }}
      shouldShow={({ editor: e, state: s, element }) => {
        if (!e.isEditable || !(e.view.hasFocus() || element.contains(document.activeElement))) return false;
        if (e.isActive('image')) return true;
        if (e.isActive('codeBlock')) return false;
        if (s.selection.empty) return e.isActive('link') || e.isActive('table');
        return s.doc.textBetween(s.selection.from, s.selection.to).length > 0;
      }}
    >
      {content}
    </BubbleMenu>
  );
};

export default SelectionToolbar;
