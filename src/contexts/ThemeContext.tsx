import React, { createContext, useContext, useState, useEffect } from 'react';

interface ThemeContextType {
  isDarkMode: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

interface ThemeProviderProps {
  children: React.ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  // Initialize with system preference
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') return true;
    if (savedTheme === 'light') return false;
    // Default to user's system preference
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Listen for system theme changes
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const handleChange = (e: MediaQueryListEvent) => {
      // Only auto-switch if user hasn't manually set a preference
      const savedTheme = localStorage.getItem('theme');
      if (!savedTheme) {
        setIsDarkMode(e.matches);
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Update document class and theme-color meta tags when theme changes
  useEffect(() => {
    // Update both meta tags for proper theme-color on all browsers
    const metaThemeColorLight = document.querySelector('meta[name="theme-color"][media*="light"]');
    const metaThemeColorDark = document.querySelector('meta[name="theme-color"][media*="dark"]');

    if (isDarkMode) {
      document.documentElement.classList.add('dark-theme');
      // Update both meta tags to dark color (Safari needs this)
      if (metaThemeColorLight) metaThemeColorLight.setAttribute('content', '#262624');
      if (metaThemeColorDark) metaThemeColorDark.setAttribute('content', '#262624');
    } else {
      document.documentElement.classList.remove('dark-theme');
      // Restore proper colors for each meta tag
      if (metaThemeColorLight) metaThemeColorLight.setAttribute('content', '#f3f4f1');
      if (metaThemeColorDark) metaThemeColorDark.setAttribute('content', '#262624');
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    // Saved only when chosen, so everyone else keeps following their system.
    localStorage.setItem('theme', isDarkMode ? 'light' : 'dark');
    setIsDarkMode(!isDarkMode);
  };

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};