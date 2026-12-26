import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Starts each newly opened page at the top; without it, the new page keeps the
 * old one's scroll position. Back and Forward are left to the browser, and
 * links to a #section to the page itself.
 */
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (navigationType !== 'POP' && !hash) window.scrollTo(0, 0);
    // Only on a change of page, not of its query or hash.
  }, [pathname]);

  return null;
};

export default ScrollToTop;
