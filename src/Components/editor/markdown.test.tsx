import React from 'react';
import { Editor, type JSONContent } from '@tiptap/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test } from 'vitest';
import Markdown from '../common/Markdown';
import { BLOCKS, filterBlocks } from './blocks';
import { buildExtensions } from './extensions';
import { imageUrls, mapImages, parseMarkdown, serializeMarkdown } from './markdown';
import { looksLikeMarkdown } from './paste';
import { normalizeLink } from './SelectionToolbar';

let editor: Editor | undefined;
const load = (content: JSONContent | string) => {
  editor?.destroy();
  editor = new Editor({
    extensions: buildExtensions({ placeholder: '', resolveImage: src => src.replace('draft-image:', 'blob:') }),
    content,
  });
  editor.state.doc.check();
  return editor;
};
const save = (e: Editor) => serializeMarkdown(e.getJSON());
afterEach(() => { editor?.destroy(); editor = undefined; });

/** What a reader sees. */
const page = (markdown: string) =>
  renderToStaticMarkup(<Markdown>{markdown}</Markdown>).replace(/\s*\n\s*/g, ' ').replace(/> </g, '><');

test.each([
  ['headings', '# One\n\n## Two\n\n#### Four'],
  ['inline marks', 'Some **bold**, *italic*, ~~gone~~, `code`, **`both`** and [a `link`](https://example.com/a_b).'],
  ['spaced-out list', '- one\n\n- two\n\n  more'],
  ['nested lists', '- one\n  - two\n    1. three\n- four'],
  ['numbered list from 3', '3. three\n4. four'],
  ['to-dos', '- [ ] open\n- [x] done\n  - [ ] nested'],
  ['quote', '> quoted\n>\n> - list'],
  ['code block', '```tsx\n# not a heading\n<div>{a * b}</div>\n\n  indented\n```'],
  ['code in a numbered list', '1. Run:\n\n   ```yaml\n   a:\n     b: 1\n   ```\n2. next'],
  ['code in a nested list', '1. a\n   - b\n\n     ```js\n     x\n       y\n     ```'],
  ['code containing a fence', '````md\n```js\nx\n```\n````'],
  ['HTML as text', 'use a <div> tag and List<string>\n\ntext'],
  ['HTML blocks', '<div>hello</div>\n\n<!-- note -->\n\ntext'],
  ['entities', '&copy; &mdash; a &lt; b &amp;copy;'],
  ['divider', 'a\n\n---\n\nb'],
  ['line break', 'one  \ntwo\\\nthree'],
  ['photo', '![A [nice] diagram](https://cdn.example.com/x_1.webp?v=1)'],
  ['linked photo', '[![alt](https://a.b/i.png)](https://a.b)'],
  ['table', '| a | b |\n| - | - |\n| x \\| y | `c` **d** |'],
  ['footnote', 'text[^1]\n\n[^1]: The note'],
  ['reference link', 'see [docs][d]\n\n[d]: https://a.b/c'],
  ['awkward links', '[a](<https://e.com/a b>) [b](https://e.com/a\\(b) [c](https://e.com/Foo_(bar))'],
  ['escapes', '\\# no\n\n1\\. no\n\n\\- no\n\n2 * 3 * 4 snake_case_name \\*no\\*'],
])('%s look the same to readers after a trip through the editor', (_name, markdown) => {
  const once = save(load(parseMarkdown(markdown)));
  expect(page(once)).toBe(page(markdown));
  expect(save(load(parseMarkdown(once)))).toBe(once);
});

test.each([
  '# not a heading', '1. not a list', '- not a list', '+ not a list', '> not a quote', '| no | table |',
  '2 * 3 * 4', 'snake_case_name', '<b>shown</b>', '&copy;', '[x](y)', 'a\\b',
])('typed text %j is still plain text once saved', text => {
  const e = load('');
  e.commands.insertContent({ type: 'text', text });
  const saved = save(e);
  load(parseMarkdown(saved));
  expect(editor!.state.doc.firstChild!.type.name).toBe('paragraph');
  expect(editor!.getText().trim()).toBe(text);
});

const run = (text: string, ...marks: string[]): JSONContent => ({ type: 'text', text, marks: marks.map(type => ({ type })) });
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph', content }] });

test.each([
  ['overlapping marks', paragraph(run('one ', 'bold'), run('two', 'bold', 'italic'), run('three', 'italic'))],
  ['bold ending in punctuation', paragraph(run('Note:', 'bold'), run('text'))],
  ['bold with a trailing space', paragraph(run('bold ', 'bold'), run('text'))],
])('%s keep their formatting', (name, doc) => {
  const e = load(doc);
  const html = e.getHTML();
  const saved = save(e);
  expect(page(saved)).not.toMatch(/&lt;|\*/);
  if (!name.includes('space')) expect(load(parseMarkdown(saved)).getHTML()).toBe(html);
});

test('an address typed in full becomes a working link', () => {
  const saved = serializeMarkdown(paragraph({ type: 'text', text: 'see https://a.com/x_y_z.' }));
  expect(page(saved)).toContain('href="https://a.com/x_y_z"');
  expect(page(saved)).toContain('</a>.');
});

test('an empty to-do is still a to-do on the page', () => {
  const saved = serializeMarkdown({ type: 'doc', content: [
    { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }] },
  ] });
  expect(page(saved)).toContain('type="checkbox"');
  expect(load(parseMarkdown(saved)).getText().trim()).toBe('');
});

test('a photo shows its preview but keeps its placeholder address when copied', () => {
  const html = load(parseMarkdown('![](draft-image:abc)')).getHTML();
  expect(html).toContain('src="blob:abc"');
  expect(save(load(html))).toBe('![](draft-image:abc)');
});

test('photos are found and changed whatever their description says', () => {
  const markdown = '![Fig [1]](draft-image:a)\n\ntext\n\n![b\\]](https://x/y.png)';
  expect(imageUrls(markdown)).toEqual(['draft-image:a', 'https://x/y.png']);
  expect(mapImages(markdown, url => (url.startsWith('draft') ? null : url))).toBe('text\n\n![b\\]](https://x/y.png)');
});

test('the / menu puts matching names ahead of matching keywords', () => {
  expect(filterBlocks(BLOCKS, 'h2')[0].id).toBe('h2');
  expect(filterBlocks(BLOCKS, 'check').map(b => b.id)).toEqual(['todo']);
  expect(filterBlocks(BLOCKS, 't')[0].id).toBe('text');
  expect(filterBlocks(BLOCKS, 'zzz')).toEqual([]);
});

test('only text with Markdown syntax is converted on paste', () => {
  expect(looksLikeMarkdown('## Title\n\ntext')).toBe(true);
  expect(looksLikeMarkdown('see [this](https://a.b)')).toBe(true);
  expect(looksLikeMarkdown('2 * 3 * 4, snake_case and #hashtag')).toBe(false);
});

test('links are completed, and unsafe ones refused', () => {
  expect(normalizeLink('example.com/x')).toBe('https://example.com/x');
  expect(normalizeLink('me@example.com')).toBe('mailto:me@example.com');
  expect(normalizeLink('localhost:3000')).toBe('https://localhost:3000');
  expect(normalizeLink('javascript:alert(1)')).toBeNull();
});
