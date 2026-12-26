import React from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { rehypeHeadingIds } from '../blog/headings';
import './Markdown.css';

// Element mapping shared by blog posts and project write-ups. Headings get ids
// from rehypeHeadingIds so the table of contents can link to them.
const components: Components = {
  h1: ({ children, id }) => <h1 id={id} className="markdown-h1">{children}</h1>,
  h2: ({ children, id }) => <h2 id={id} className="markdown-h2">{children}</h2>,
  h3: ({ children, id }) => <h3 id={id} className="markdown-h3">{children}</h3>,
  h4: ({ children, id }) => <h4 id={id} className="markdown-h4">{children}</h4>,
  h5: ({ children, id }) => <h5 id={id} className="markdown-h5">{children}</h5>,
  h6: ({ children, id }) => <h6 id={id} className="markdown-h6">{children}</h6>,
  p: ({ children }) => <p className="markdown-p">{children}</p>,
  code: ({ children, className }) => {
    const isInline = !className;
    return isInline
      ? <code className="markdown-code-inline">{children}</code>
      : <code className={`markdown-code-block ${className}`}>{children}</code>;
  },
  pre: ({ children }) => <pre className="markdown-pre">{children}</pre>,
  blockquote: ({ children }) => <blockquote className="markdown-blockquote">{children}</blockquote>,
  ul: ({ children, className }) => <ul className={`markdown-ul ${className ?? ''}`.trim()}>{children}</ul>,
  ol: ({ children }) => <ol className="markdown-ol">{children}</ol>,
  li: ({ children, className }) => <li className={`markdown-li ${className ?? ''}`.trim()}>{children}</li>,
  a: ({ children, href }) => {
    const safe = !href || /^(https?:|mailto:|#|\/)/.test(href);
    return (
      <a className="markdown-link" href={safe ? href : '#'} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => <img className="markdown-img" src={src} alt={alt} />,
  table: ({ children }) => <table className="markdown-table">{children}</table>,
  th: ({ children }) => <th className="markdown-th">{children}</th>,
  td: ({ children }) => <td className="markdown-td">{children}</td>,
};

const Markdown: React.FC<{ children: string }> = ({ children }) => (
  <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHeadingIds]} components={components}>
    {children}
  </ReactMarkdown>
);

export default Markdown;
