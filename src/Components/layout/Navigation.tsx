import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import AuthDropdown from '../auth/AuthDropdown';
import CatToggle from './CatToggle';
import { useAuth } from '../../auth/useAuth';
import { useTheme } from '../../contexts/ThemeContext';
import { ContrastIcon } from '../icons';
import './Navigation.css';

const Navigation: React.FC = () => {
  const location = useLocation();
  const { hasCrudRole, isAuthenticated } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const mobileMenuRef = React.useRef<HTMLDivElement>(null);
  const hamburgerRef = React.useRef<HTMLButtonElement>(null);

  // Sub-pages count too, so a blog post keeps "Blog" marked.
  const isActive = (path: string) =>
    location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`));

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
  };

  // Close mobile menu when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedInsideMenu = mobileMenuRef.current?.contains(target);
      const clickedHamburger = hamburgerRef.current?.contains(target);

      if (!clickedInsideMenu && !clickedHamburger && mobileMenuOpen) {
        closeMobileMenu();
      }
    };

    if (mobileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [mobileMenuOpen]);

  return (
    <nav className="navigation">
      <div className="nav-container">
        <Link to="/" className="nav-brand">
          Hassan Baig
        </Link>

        <div ref={mobileMenuRef} className={`nav-menu ${mobileMenuOpen ? 'mobile-open' : ''}`}>
          <Link
            to="/"
            className={`nav-link ${isActive('/') ? 'active' : ''}`}
            onClick={closeMobileMenu}
          >
            About
          </Link>

          <Link
            to="/projects"
            className={`nav-link ${isActive('/projects') ? 'active' : ''}`}
            onClick={closeMobileMenu}
          >
            Projects
          </Link>

          <Link
            to="/photos"
            className={`nav-link ${isActive('/photos') ? 'active' : ''}`}
            onClick={closeMobileMenu}
          >
            Photos
          </Link>

          <Link
            to="/blog"
            className={`nav-link ${isActive('/blog') ? 'active' : ''}`}
            onClick={closeMobileMenu}
          >
            Blog
          </Link>

          {hasCrudRole() && (
            <Link
              to="/photo-upload"
              className={`nav-link ${isActive('/photo-upload') ? 'active' : ''}`}
              onClick={closeMobileMenu}
            >
              Upload
            </Link>
          )}

          {hasCrudRole() && (
            <Link
              to="/blog-editor"
              className={`nav-link ${isActive('/blog-editor') ? 'active' : ''}`}
              onClick={closeMobileMenu}
            >
              Write
            </Link>
          )}
        </div>

        <div className="nav-actions">
          <button
            className="theme-toggle-nav"
            onClick={toggleTheme}
            title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <ContrastIcon size={18} />
          </button>
          <CatToggle />
          {isAuthenticated && <AuthDropdown />}

          {/* Hamburger menu button for mobile - inside nav-actions */}
          <button
            ref={hamburgerRef}
            className={`hamburger-button ${mobileMenuOpen ? 'open' : ''}`}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            <span className={`hamburger-line ${mobileMenuOpen ? 'open' : ''}`}></span>
            <span className={`hamburger-line ${mobileMenuOpen ? 'open' : ''}`}></span>
            <span className={`hamburger-line ${mobileMenuOpen ? 'open' : ''}`}></span>
          </button>
        </div>
      </div>
    </nav>
  );
};

export default Navigation;