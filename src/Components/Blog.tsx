import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getBlogs,
  BlogPost,
  parseTags,
  formatBlogDate,
  sortBlogsByDate,
  filterBlogsByTag,
} from '../api/blog-api';
import MahoragaLoader from './MahoragaLoader';
import './Blog.css';

const postPath = (post: BlogPost) => `/blog/${post.id.replace('.md', '')}`;

interface PostEntryProps {
  post: BlogPost;
  activeTag: string | null;
  onTag: (tag: string) => void;
  featured?: boolean;
}

/**
 * One post. The title link stretches over the whole entry via ::after, so the
 * entry is clickable while its tag buttons stay separately clickable above it.
 * If the post has photos, the first one is used as a cover.
 */
const PostEntry: React.FC<PostEntryProps> = ({ post, activeTag, onTag, featured = false }) => {
  const tags = parseTags(post.tags);
  const cover = post.photoUrls?.[0];
  const isActive = (tag: string) => !!activeTag && tag.toLowerCase() === activeTag.toLowerCase();

  return (
    <article className={`post-entry${featured ? ' post-entry--featured' : ''}${cover ? ' has-cover' : ''}`}>
      {cover && (
        <div className="post-cover">
          <img src={cover} alt="" loading={featured ? 'eager' : 'lazy'} decoding="async" />
        </div>
      )}
      <div className="post-entry-body">
        <p className="post-meta">
          {featured && <span className="post-latest">Latest post</span>}
          <time>{formatBlogDate(post.createdDate || post.lastModified)}</time>
        </p>
        <h2 className="post-title">
          <Link to={postPath(post)} className="post-title-link">
            {post.title || 'Untitled post'}
          </Link>
        </h2>
        {post.summary && <p className="post-summary">{post.summary}</p>}
        {tags.length > 0 && (
          <div className="post-tags">
            {tags.map(tag => (
              <button
                key={tag}
                type="button"
                className={`post-tag${isActive(tag) ? ' active' : ''}`}
                onClick={() => onTag(tag)}
                aria-pressed={isActive(tag)}
                aria-label={`Filter by tag ${tag}`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
};

const Blog: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeTag = searchParams.get('tag');

  useEffect(() => {
    loadBlogs();
  }, []);

  // Jump back to the top when the filter changes so you don't land mid-page
  const shownTag = useRef(activeTag);
  useEffect(() => {
    if (shownTag.current === activeTag) return;
    shownTag.current = activeTag;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTag]);

  const loadBlogs = async () => {
    try {
      setLoading(true);
      setError(null);
      const blogs = await getBlogs();
      setBlogPosts(sortBlogsByDate(blogs));
    } catch (err: any) {
      console.error('Failed to load blogs:', err);
      const errorMessage = err.response?.data?.error || err.message || 'Unknown error occurred';
      setError(`Failed to load blog posts: ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  const visiblePosts = useMemo(
    () => filterBlogsByTag(blogPosts, activeTag),
    [blogPosts, activeTag]
  );

  const clearTag = () => {
    setSearchParams({});
  };

  // Clicking the tag that's already active toggles the filter back off
  const toggleTag = (tag: string) => {
    if (activeTag && tag.toLowerCase() === activeTag.toLowerCase()) {
      clearTag();
    } else {
      setSearchParams({ tag });
    }
  };

  if (loading) {
    return (
      <div className="page">
        <MahoragaLoader label="Loading blog posts…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="blog-error">
          <h2>The blog didn't load</h2>
          <p>{error}</p>
          <button onClick={loadBlogs} className="retry-btn">
            Try again
          </button>
        </div>
      </div>
    );
  }

  const [latest, ...rest] = visiblePosts;

  return (
    <div className="page blog">
      <header className="page-header">
        <h1 className="page-title">Blog</h1>
        <p className="page-intro">
          Thoughts, ideas, and whatever I'm into.
        </p>
      </header>

      {activeTag && latest && (
        <p className="tag-status">
          Posts tagged “{activeTag}”
          <button type="button" className="tag-status-clear" onClick={clearTag}>
            Show all posts
          </button>
        </p>
      )}

      {!latest ? (
        <div className="posts-empty">
          <p>No posts tagged “{activeTag}”.</p>
          <button onClick={clearTag} className="retry-btn">
            Show all posts
          </button>
        </div>
      ) : (
        <>
          <PostEntry post={latest} activeTag={activeTag} onTag={toggleTag} featured />
          {rest.length > 0 && (
            <div className="posts-grid">
              {rest.map(post => (
                <PostEntry key={post.id} post={post} activeTag={activeTag} onTag={toggleTag} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default Blog;
