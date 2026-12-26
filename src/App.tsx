import React, { Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './auth/AuthProvider';
import Layout from './Components/layout/Layout';
import ScrollToTop from './Components/layout/ScrollToTop';
import Home from './Components/Home';
import Projects from './Components/projects/Projects';
import PhotoGallery from './Components/photos/PhotoGallery';
import Blog from './Components/Blog';
import AdminRoute from './Components/auth/AdminRoute';
import MahoragaLoader from './Components/MahoragaLoader';
import { API_BASE_URL } from './api/api-client';
import { lazyPage } from './utils/lazyPage';

// These bring in the Markdown renderer, which the first page never needs. They
// are fetched as soon as the browser is idle, so opening one is still instant.
const loadBlogPost = () => import('./Components/blog/BlogPost');
const loadProjectDetail = () => import('./Components/projects/ProjectDetail');
const BlogPost = lazyPage(loadBlogPost);
const ProjectDetail = lazyPage(loadProjectDetail);

// The editors are large and only ever used by the admin, so visitors don't download them.
const ProjectEditor = lazyPage(() => import('./Components/projects/ProjectEditor'));
const BlogEditor = lazyPage(() => import('./Components/blog/BlogEditor'));
const PhotoUpload = lazyPage(() => import('./Components/photos/PhotoUpload'));
const BlogUpload = lazyPage(() => import('./Components/blog/BlogUpload'));

const App: React.FC = () => {
  // Wake up the backend server on app load
  useEffect(() => {
    fetch(`${API_BASE_URL}/health/wake`)
      .catch(() => {
        // Silently fail - this is just to wake up the server
        console.log('Backend wake-up call initiated');
      });
  }, []);

  useEffect(() => {
    const prefetch = () => {
      // If this fails, opening the page simply tries again.
      loadBlogPost().catch(() => undefined);
      loadProjectDetail().catch(() => undefined);
    };
    // Safari has no requestIdleCallback.
    if (!window.requestIdleCallback) {
      const timer = window.setTimeout(prefetch, 2000);
      return () => window.clearTimeout(timer);
    }
    const handle = window.requestIdleCallback(prefetch, { timeout: 5000 });
    return () => window.cancelIdleCallback(handle);
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <Router>
          <ScrollToTop />
          <Layout>
            <Suspense fallback={<div className="page"><MahoragaLoader label="Loading…" /></div>}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/projects/new" element={
                  <AdminRoute>
                    <ProjectEditor key="new" />
                  </AdminRoute>
                } />
                <Route path="/projects/:id" element={<ProjectDetail />} />
                <Route path="/projects/:id/edit" element={
                  <AdminRoute>
                    <ProjectEditor key="edit" />
                  </AdminRoute>
                } />
                <Route path="/photo-upload" element={
                  <AdminRoute>
                    <PhotoUpload />
                  </AdminRoute>
                } />
                <Route path="/photos" element={<PhotoGallery />} />
                <Route path="/blog" element={<Blog />} />
                <Route path="/blog/:id" element={<BlogPost />} />
                <Route path="/blog/:id/edit" element={
                  <AdminRoute>
                    <BlogEditor />
                  </AdminRoute>
                } />
                <Route path="/blog-upload" element={
                  <AdminRoute>
                    <BlogUpload />
                  </AdminRoute>
                } />
                <Route path="/blog-editor" element={
                  <AdminRoute>
                    <BlogEditor />
                  </AdminRoute>
                } />
              </Routes>
            </Suspense>
          </Layout>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
