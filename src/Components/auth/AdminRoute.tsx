import React from 'react';
import { useAuth } from '../../auth/useAuth';
import MahoragaLoader from '../MahoragaLoader';
import './ProtectedRoute.css';

interface AdminRouteProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

const AdminRoute: React.FC<AdminRouteProps> = ({ children, fallback }) => {
  const { isAuthenticated, hasCrudRole, isLoadingUserInfo, userInfoFailed, refreshUserInfo } = useAuth();

  if (!isAuthenticated) {
    return (
      <div>
        {fallback || (
          <div className="protected-route-message">
            <div className="access-card">
              <h2>Authentication Required</h2>
              <p>Please sign in to access this feature.</p>
              <div className="access-hint">
                Use “Sign in” at the bottom of the page.
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (isLoadingUserInfo) {
    return (
      <div className="protected-route-message">
        <div className="access-card">
          <MahoragaLoader label="Loading…" size="compact" />
        </div>
      </div>
    );
  }

  if (userInfoFailed) {
    return (
      <div className="protected-route-message">
        <div className="access-card">
          <h2>Couldn't check your account</h2>
          <p>The server didn't answer. If this keeps happening, sign out and back in.</p>
          <button type="button" className="retry-btn" onClick={refreshUserInfo}>Try again</button>
        </div>
      </div>
    );
  }

  if (!hasCrudRole()) {
    return (
      <div>
        {fallback || (
          <div className="protected-route-message">
            <div className="access-card">
              <h2>CRUD Access Required</h2>
              <p>You don't have permission to access this feature.</p>
              <div className="access-hint">
                This feature requires CRUD permissions.
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return <>{children}</>;
};

export default AdminRoute;