import type { JSONContent } from '@tiptap/core';
import type { Definition, List, ListItem, Nodes, Paragraph, PhrasingContent, Root, RootContent } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';

// Converts between Markdown and the editor's document. It goes through remark,
// which also renders the published page, so both always agree on what a piece
// of Markdown means.

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkStringify, { bullet: '-', emphasis: '*', rule: '-', listItemIndent: 'one' })
  .freeze();

const parse = (markdown: string): Root => processor.parse(markdown);
const stringify = (tree: Root): string => processor.stringify(tree).replace(/^\n+|\n+$/g, '');

type Mark = NonNullable<JSONContent['marks']>[number];
type WithChildren = { children: Nodes[] };

/* ---------- Markdown to editor ---------- */

const NBSP = '\u00a0';

const toDocument = (markdown: string, tree: Root): JSONContent => {
  const definitions = new Map<string, Definition>();
  const collect = (node: Nodes) => {
    if (node.type === 'definition' && !definitions.has(node.identifier)) definitions.set(node.identifier, node);
    if ('children' in node) (node as WithChildren).children.forEach(collect);
  };
  collect(tree);

  const sourceOf = (node: Nodes) =>
    markdown.slice(node.position?.start.offset ?? 0, node.position?.end.offset ?? 0);
  // Whatever the editor has no block for is shown as its source, and saved back exactly.
  const rawBlock = (node: Nodes): JSONContent => ({ type: 'rawBlock', attrs: { source: sourceOf(node) } });
  let keepDefinitions = false;
  const rawInline = (node: Nodes): JSONContent => {
    keepDefinitions = true;
    return { type: 'rawInline', attrs: { source: sourceOf(node) } };
  };

  const text = (value: string, marks: Mark[]): JSONContent[] =>
    value ? [{ type: 'text', text: value, ...(marks.length > 0 && { marks }) }] : [];

  const hasImage = (node: Nodes): boolean =>
    node.type === 'image' || node.type === 'imageReference'
    || ('children' in node && (node as WithChildren).children.some(hasImage));

  const inline = (nodes: Nodes[], marks: Mark[] = []): JSONContent[] =>
    nodes.flatMap((node): JSONContent[] => {
      const within = (mark: Mark) => inline((node as WithChildren).children, [...marks, mark]);
      switch (node.type) {
        // A single line break in the source is only a space on the page.
        case 'text': return text(node.value.replace(/[ \t]*\n[ \t]*/g, ' '), marks);
        // The page shows inline HTML as the characters themselves.
        case 'html': return text(node.value.replace(/\n/g, ' '), marks);
        case 'inlineCode': return text(node.value, [...marks, { type: 'code' }]);
        case 'break': return [{ type: 'hardBreak' }];
        case 'strong': return within({ type: 'bold' });
        case 'emphasis': return within({ type: 'italic' });
        case 'delete': return within({ type: 'strike' });
        case 'link':
          return hasImage(node) ? [rawInline(node)] : within({ type: 'link', attrs: { href: node.url } });
        case 'linkReference': {
          const target = definitions.get(node.identifier);
          return target && !hasImage(node) ? within({ type: 'link', attrs: { href: target.url } }) : [rawInline(node)];
        }
        default: return [rawInline(node)];
      }
    });

  const imageFrom = (node: Nodes): JSONContent | null => {
    if (node.type === 'image') return { type: 'image', attrs: { src: node.url, alt: node.alt ?? '', title: node.title ?? null } };
    if (node.type !== 'imageReference') return null;
    const target = definitions.get(node.identifier);
    return target ? { type: 'image', attrs: { src: target.url, alt: node.alt ?? '', title: target.title ?? null } } : null;
  };

  /** Photos are blocks of their own in the editor, so text around one is split off. */
  const paragraph = (node: Paragraph): JSONContent[] => {
    const out: JSONContent[] = [];
    let run: Nodes[] = [];
    const flush = () => {
      const content = inline(run);
      run = [];
      if (content.some(c => c.type !== 'text' || c.text!.trim())) out.push({ type: 'paragraph', content });
    };
    for (const child of node.children) {
      const image = imageFrom(child);
      if (image) {
        flush();
        out.push(image);
      } else run.push(child);
    }
    flush();
    return out;
  };

  const listItem = (item: ListItem, type: 'listItem' | 'taskItem', loose: boolean): JSONContent => {
    let content = blocks(item.children);
    const first = content[0];
    if (type === 'taskItem' && first?.type === 'paragraph' && first.content?.length === 1 && first.content[0].text === NBSP) {
      content = [{ type: 'paragraph' }, ...content.slice(1)];
    }
    if (content[0]?.type !== 'paragraph') content.unshift({ type: 'paragraph' });
    return { type, content, attrs: { loose, ...(type === 'taskItem' && { checked: item.checked === true }) } };
  };

  const list = (node: List): JSONContent[] => {
    // Blank lines anywhere in a list space out all of it.
    const loose = node.spread === true || node.children.some(item => item.spread);
    const isTask = (item: ListItem) => typeof item.checked === 'boolean';
    if (node.ordered) {
      if (node.children.some(isTask)) return [rawBlock(node)];
      return [{ type: 'orderedList', attrs: { start: node.start ?? 1 }, content: node.children.map(i => listItem(i, 'listItem', loose)) }];
    }
    // To-dos and plain bullets are different lists here, so a mixed one is split.
    const out: JSONContent[] = [];
    for (const item of node.children) {
      const [listType, itemType] = isTask(item) ? ['taskList', 'taskItem'] as const : ['bulletList', 'listItem'] as const;
      const last = out[out.length - 1];
      if (last?.type === listType) last.content!.push(listItem(item, itemType, loose));
      else out.push({ type: listType, content: [listItem(item, itemType, loose)] });
    }
    return out;
  };

  const block = (node: Nodes): JSONContent[] => {
    switch (node.type) {
      case 'paragraph': return paragraph(node);
      case 'heading': return [{ type: 'heading', attrs: { level: node.depth }, content: inline(node.children) }];
      case 'blockquote': {
        const content = blocks(node.children);
        return [{ type: 'blockquote', content: content.length > 0 ? content : [{ type: 'paragraph' }] }];
      }
      case 'list': return list(node);
      case 'code': return [{
        type: 'codeBlock',
        attrs: { language: [node.lang, node.meta].filter(Boolean).join(' ') || null },
        content: text(node.value, []),
      }];
      case 'thematicBreak': return [{ type: 'horizontalRule' }];
      case 'table': {
        const width = Math.max(...node.children.map(row => row.children.length));
        return [{
          type: 'table',
          content: node.children.map((row, r) => ({
            type: 'tableRow',
            content: Array.from({ length: width }, (_, c) => ({
              type: r === 0 ? 'tableHeader' : 'tableCell',
              content: [{ type: 'paragraph', content: inline(row.children[c]?.children ?? []) }],
            })),
          })),
        }];
      }
      // Links and photos have been given the address itself.
      case 'definition': return [];
      default: return [rawBlock(node)];
    }
  };

  const blocks = (nodes: Nodes[]): JSONContent[] => nodes.flatMap(block);

  const content = blocks(tree.children);
  // …but anything kept as source may still refer to them.
  if (keepDefinitions) content.push(...[...definitions.values()].map(rawBlock));
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] };
};

export const parseMarkdown = (markdown: string): JSONContent => toDocument(markdown, parse(markdown));

/* ---------- Editor to Markdown ---------- */

const BARE_URL = /https?:\/\/[^\s<>]*[^\s<>.,;:!?'")\]}]/g;

/** Text, with any address typed out in full made into a link. */
const plainText = (value: string, linkUrls: boolean): PhrasingContent[] => {
  if (!linkUrls) return [{ type: 'text', value }];
  const out: PhrasingContent[] = [];
  let at = 0;
  for (const match of value.matchAll(BARE_URL)) {
    if (match.index > at) out.push({ type: 'text', value: value.slice(at, match.index) });
    out.push({ type: 'link', url: match[0], children: [{ type: 'text', value: match[0] }] });
    at = match.index + match[0].length;
  }
  if (at < value.length) out.push({ type: 'text', value: value.slice(at) });
  return out;
};

const sameMark = (a: Mark, b: Mark) => a.type === b.type && a.attrs?.href === b.attrs?.href;
const WRAPPERS = { bold: 'strong', italic: 'emphasis', strike: 'delete' } as const;

/**
 * Marks are flags on runs of text in the editor but nested in Markdown. Wrap
 * the longest stretch sharing a mark, then repeat inside it; where two marks
 * only partly overlap, the shorter one is closed and opened again.
 */
const phrasing = (nodes: JSONContent[], insideLink = false): PhrasingContent[] => {
  const out: PhrasingContent[] = [];
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i];
    const marks = (node.marks ?? []).filter(m => m.type === 'link' || m.type in WRAPPERS);

    if (marks.length === 0) {
      if (node.type === 'hardBreak') out.push({ type: 'break' });
      else if (node.type === 'rawInline') out.push({ type: 'html', value: node.attrs?.source ?? '' });
      else if (node.marks?.some(m => m.type === 'code')) out.push({ type: 'inlineCode', value: node.text ?? '' });
      else out.push(...plainText(node.text ?? '', !insideLink));
      i++;
      continue;
    }

    const reach = (mark: Mark) => {
      let end = i;
      while (end < nodes.length && nodes[end].marks?.some(m => sameMark(m, mark))) end++;
      return end;
    };
    const mark = marks.reduce((best, m) => (reach(m) > reach(best) ? m : best));
    const end = reach(mark);
    const inner = nodes.slice(i, end).map(n => ({ ...n, marks: n.marks!.filter(m => !sameMark(m, mark)) }));
    i = end;

    if (mark.type === 'link') {
      out.push({ type: 'link', url: mark.attrs?.href ?? '', children: phrasing(inner, true) as never });
      continue;
    }

    // "**bold **" isn't bold in Markdown: spaces at the edges belong outside.
    const isCode = (n: JSONContent) => n.marks?.some(m => m.type === 'code');
    let before = '';
    let after = '';
    const first = inner[0];
    if (first.text && !isCode(first)) {
      before = first.text.match(/^\s*/)![0];
      inner[0] = { ...first, text: first.text.slice(before.length) };
    }
    const last = inner[inner.length - 1];
    if (last.text && !isCode(last)) {
      after = last.text.match(/\s*$/)![0];
      inner[inner.length - 1] = { ...last, text: last.text.slice(0, last.text.length - after.length) };
    }
    const kept = inner.filter(n => n.type !== 'text' || n.text);
    if (before) out.push({ type: 'text', value: before });
    if (kept.length > 0) {
      out.push({ type: WRAPPERS[mark.type as keyof typeof WRAPPERS], children: phrasing(kept, insideLink) });
    }
    if (after) out.push({ type: 'text', value: after });
  }
  return out;
};

/** A paragraph's content, without the line breaks at its end that Markdown can't express. */
const inlineOf = (node: JSONContent): PhrasingContent[] => {
  const content = [...(node.content ?? [])];
  while (content[content.length - 1]?.type === 'hardBreak') content.pop();
  return phrasing(content);
};

const isBlank = (node: JSONContent) => node.type === 'paragraph' && inlineOf(node).length === 0;

const toBlocks = (nodes: JSONContent[] = []): RootContent[] => nodes.filter(n => !isBlank(n)).map(toBlock);

const toItem = (node: JSONContent): ListItem => {
  const children = toBlocks(node.content) as ListItem['children'];
  const isTask = node.type === 'taskItem';
  // An empty to-do needs something after the box, or it isn't a to-do.
  if (isTask && children[0]?.type !== 'paragraph') {
    children.unshift({ type: 'paragraph', children: [{ type: 'html', value: '&nbsp;' }] });
  }
  const spread = node.attrs?.loose === true || children.filter(c => c.type === 'paragraph').length > 1;
  return { type: 'listItem', spread, checked: isTask ? node.attrs?.checked === true : null, children };
};

const toBlock = (node: JSONContent): RootContent => {
  switch (node.type) {
    case 'heading': return { type: 'heading', depth: node.attrs?.level ?? 2, children: inlineOf(node) };
    case 'blockquote': return { type: 'blockquote', children: toBlocks(node.content) as never };
    case 'bulletList':
    case 'taskList':
    case 'orderedList': {
      const ordered = node.type === 'orderedList';
      const children = (node.content ?? []).map(toItem);
      return {
        type: 'list', ordered, start: ordered ? node.attrs?.start ?? 1 : null,
        spread: children.some(item => item.spread), children,
      };
    }
    case 'codeBlock': {
      const [lang, ...meta] = ((node.attrs?.language as string | null) ?? '').split(' ');
      return { type: 'code', lang: lang || null, meta: meta.join(' ') || null, value: node.content?.map(c => c.text ?? '').join('') ?? '' };
    }
    case 'horizontalRule': return { type: 'thematicBreak' };
    case 'image': return {
      type: 'paragraph',
      children: [{ type: 'image', url: node.attrs?.src ?? '', alt: node.attrs?.alt ?? '', title: node.attrs?.title ?? null }],
    };
    case 'table': return {
      type: 'table',
      children: (node.content ?? []).map(row => ({
        type: 'tableRow',
        children: (row.content ?? []).map(cell => ({
          type: 'tableCell',
          // A cell is a single line in Markdown.
          children: phrasing((cell.content ?? []).flatMap(p => p.content ?? [])
            .map(n => (n.type === 'hardBreak' ? { type: 'text', text: ' ' } : n))) as never,
        })),
      })),
    };
    case 'rawBlock': return { type: 'html', value: node.attrs?.source ?? '' };
    default: return { type: 'paragraph', children: inlineOf(node) };
  }
};

export const serializeMarkdown = (doc: JSONContent): string =>
  stringify({ type: 'root', children: toBlocks(doc.content) });

/* ---------- Photos in a piece of Markdown ---------- */

const walkImages = (node: Nodes, visit: (image: { url: string }) => boolean) => {
  if (!('children' in node)) return;
  const parent = node as WithChildren;
  parent.children = parent.children.filter(child =>
    child.type === 'image' || child.type === 'definition' ? visit(child) : (walkImages(child, visit), true));
};

/** The address of every photo, in order, however its description is written. */
export const imageUrls = (markdown: string): string[] => {
  // Parsing a long post is slow, and most text has no photos.
  if (!markdown.includes('![')) return [];
  const urls: string[] = [];
  walkImages(parse(markdown), image => { urls.push(image.url); return true; });
  return urls;
};

/** Gives photos new addresses. Returning null removes the photo. */
export const mapImages = (markdown: string, change: (url: string) => string | null): string => {
  const tree = parse(markdown);
  walkImages(tree, image => {
    const url = change(image.url);
    if (url !== null) image.url = url;
    return url !== null;
  });
  tree.children = tree.children.filter(n => n.type !== 'paragraph' || n.children.length > 0);
  return stringify(tree);
};
