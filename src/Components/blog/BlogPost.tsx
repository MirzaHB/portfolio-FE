import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { getBlog, getBlogContent, deleteBlog, BlogPost as BlogPostType, formatBlogDate, parseTags } from '../../api/blog-api';
import { useAuth } from '../../auth/useAuth';
import TableOfContents from './TableOfContents';
import { scrollToHeading } from './headings';
import Markdown from '../common/Markdown';
import MahoragaLoader from '../MahoragaLoader';
import './BlogPost.css';

const BlogPost: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [blogPost, setBlogPost] = useState<BlogPostType | null>(null);
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const { isAdmin, getAccessToken } = useAuth();

  useEffect(() => {
    if (!id) {
      setError('Blog post ID not provided');
      setLoading(false);
      return;
    }

    loadBlogPost();
  }, [id]);

  const contentRef = useRef<HTMLDivElement>(null);
  const scrolledToHashFor = useRef<string | null>(null);

  // Shared section links (/blog/my-post#setup): the browser's own jump to the
  // hash happens before the post has loaded, so do it once the headings exist.
  useEffect(() => {
    const container = contentRef.current;
    const hash = window.location.hash.slice(1);
    if (loading || !container || !hash || scrolledToHashFor.current === id) return;
    scrolledToHashFor.current = id ?? null;

    const target = document.getElementById(hash);
    if (!target || !container.contains(target)) return;
    scrollToHeading(target);

    // Photos above the heading load afterwards and push it down the page, so
    // keep it lined up until they settle or the reader scrolls on their own.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => scrollToHeading(target));
    observer.observe(container);

    const userEvents = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    const stop = () => {
      observer.disconnect();
      userEvents.forEach((type) => window.removeEventListener(type, stop));
    };
    userEvents.forEach((type) => window.addEventListener(type, stop, { passive: true }));
    return stop;
  }, [loading, id]);

  const loadBlogPost = async () => {
    if (!id) return;

    try {
      setLoading(true);
      setError(null);

      // Add .md extension back for API calls
      const blogId = id.endsWith('.md') ? id : `${id}.md`;

      // Load blog metadata and content in parallel
      const [blogData, blogContent] = await Promise.all([
        getBlog(blogId),
        getBlogContent(blogId)
      ]);

      setBlogPost(blogData);
      setContent(blogContent);
    } catch (err) {
      console.error('Failed to load blog post:', err);
      setError('Failed to load blog post. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleBackClick = () => {
    navigate('/blog');
  };

  const handleDelete = async () => {
    if (!id || !isAdmin()) return;

    const confirmed = window.confirm('Are you sure you want to delete this blog post? This action cannot be undone.');
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        alert('Failed to get access token. Please try logging in again.');
        return;
      }

      const blogId = id.endsWith('.md') ? id : `${id}.md`;
      await deleteBlog(blogId, token);
      alert('Blog post deleted successfully!');
      navigate('/blog');
    } catch (error) {
      console.error('Failed to delete blog post:', error);
      alert('Failed to delete blog post. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="blog-post-container">
        <MahoragaLoader label="Loading blog post…" />
      </div>
    );
  }

  if (error || !blogPost) {
    return (
      <div className="blog-post-container">
        <div className="blog-post-error">
          <h2>This post didn't load</h2>
          <p>{error || 'Blog post not found'}</p>
          <button onClick={handleBackClick} className="retry-btn">
            Back to the blog
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="blog-post-container">
      <TableOfContents containerRef={contentRef} content={content} />

      <div className="blog-post-header">
        <div className="blog-post-actions">
          <button onClick={handleBackClick} className="back-btn" aria-label="Back to the blog">
            ←
          </button>

          {isAdmin() && (
            <div className="admin-actions">
              <Link to={`/blog/${id}/edit`} className="edit-btn">Edit</Link>
              <button
                onClick={handleDelete}
                className="delete-btn"
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          )}
        </div>

        <div className="blog-post-meta">
          <h1 className="blog-post-title">{blogPost.title || 'Untitled Post'}</h1>

          <div className="blog-post-info">
            <span className="blog-post-date">
              {formatBlogDate(blogPost.createdDate || blogPost.lastModified)}
            </span>
            {blogPost.author && (
              <>
                <span className="info-divider">•</span>
                <span className="blog-post-author">By {blogPost.author}</span>
              </>
            )}
          </div>

          {blogPost.tags && (
            <div className="blog-post-tags">
              {parseTags(blogPost.tags).map(tag => (
                <Link
                  key={tag}
                  to={`/blog?tag=${encodeURIComponent(tag)}`}
                  className="blog-post-tag"
                  aria-label={`Show posts tagged ${tag}`}
                >
                  {tag}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="blog-post-content" ref={contentRef}>
        <Markdown>{content}</Markdown>
      </div>
    </div>
  );
};

export default BlogPost;