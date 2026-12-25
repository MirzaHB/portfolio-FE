import React from 'react';
import { useAuth } from '../../auth/useAuth';
import { loginRequest } from '../../auth/auth-config';
import './Footer.css';

// Sign-in lives down here rather than in the nav: only the site owner ever
// uses it, so it shouldn't take up space at the top for everyone else.
const Footer: React.FC = () => {
  const { isAuthenticated, instance } = useAuth();

  const handleLogin = async () => {
    try {
      await instance.loginRedirect(loginRequest);
    } catch (error) {
      console.error('Login failed:', error);
    }
  };

  return (
    <footer className="site-footer">
      <div className="page site-footer-inner">
        <p className="site-footer-note">
          Hassan Baig, Calgary. Built with React and .NET, hosted on Azure.
        </p>
        <nav className="site-footer-links" aria-label="Elsewhere">
          <a href="https://github.com/MirzaHB" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a
            href="https://www.linkedin.com/in/mirza-hassan-baig-a33780229/"
            target="_blank"
            rel="noopener noreferrer"
          >
            LinkedIn
          </a>
          {!isAuthenticated && (
            <button type="button" className="site-footer-signin" onClick={handleLogin}>
              Sign in
            </button>
          )}
        </nav>
      </div>
    </footer>
  );
};

export default Footer;
