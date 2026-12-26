import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount, useIsAuthenticated, useMsal } from '@azure/msal-react';
import { API_BASE_URL } from '../api/api-client';
import { apiScopes } from './auth-config';

interface UserInfo {
  name?: string;
  email?: string;
  isAdmin?: boolean;
  oid?: string;
}

type UserInfoState = { status: 'loading' | 'failed'; info: null } | { status: 'ready'; info: UserInfo };

const LOADING: UserInfoState = { status: 'loading', info: null };

// The API's host sometimes drops a connection or is still starting up.
const RETRY_DELAYS_MS = [1000, 3000];

const useAuthState = () => {
  const isAuthenticated = useIsAuthenticated();
  const { instance } = useMsal();
  const account = useAccount();
  const [userInfo, setUserInfo] = useState<UserInfoState>(LOADING);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Ensure the active account is set if there are accounts but none is active
  useEffect(() => {
    if (isAuthenticated && !account) {
      const accounts = instance.getAllAccounts();
      if (accounts.length > 0) instance.setActiveAccount(accounts[0]);
    }
  }, [isAuthenticated, account, instance]);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!account) return null;
    try {
      const response = await instance.acquireTokenSilent({ scopes: apiScopes, account });
      return response.accessToken;
    } catch (error) {
      console.error('Failed to acquire access token:', error);
      return null;
    }
  }, [account, instance]);

  // Who the API says this is, including whether they're the admin. Cleared on
  // sign-out, which also covers returning from an unfinished one with Back.
  useEffect(() => {
    setUserInfo(LOADING);
    if (!isAuthenticated || !account) return;

    let cancelled = false;
    (async () => {
      for (let tries = 0; !cancelled; tries++) {
        let retry = true;
        try {
          const token = await getAccessToken();
          // Asking again won't help until they sign in again.
          if (!token) retry = false;
          else {
            const response = await fetch(`${API_BASE_URL}/user/info`, { headers: { Authorization: `Bearer ${token}` } });
            if (response.ok) {
              const info = await response.json() as UserInfo;
              if (!cancelled) setUserInfo({ status: 'ready', info });
              return;
            }
            console.error('Failed to fetch user info:', response.status);
            retry = response.status >= 500;
          }
        } catch (error) {
          console.error('Error calling user info API:', error);
        }
        if (!retry || tries >= RETRY_DELAYS_MS.length) break;
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS_MS[tries]));
      }
      if (!cancelled) setUserInfo({ status: 'failed', info: null });
    })();
    return () => { cancelled = true; };
  }, [isAuthenticated, account, getAccessToken, attempt]);

  // Microsoft profile photo, via the Graph API
  useEffect(() => {
    if (!isAuthenticated || !account) return;
    let url: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { accessToken } = await instance.acquireTokenSilent({ scopes: ['User.Read'], account });
        const response = await fetch('https://graph.microsoft.com/v1.0/me/photo/$value', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!response.ok || cancelled) return;
        const blob = await response.blob();
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setProfilePhotoUrl(url);
      } catch {
        // No photo: the menu shows an icon instead.
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      setProfilePhotoUrl(null);
    };
  }, [isAuthenticated, account, instance]);

  return useMemo(() => {
    const isAdmin = () => isAuthenticated && userInfo.info?.isAdmin === true;
    return {
      isAuthenticated,
      currentUser: account && {
        email: account.username,
        name: account.name || account.username,
        id: account.homeAccountId,
      },
      userInfo: userInfo.info,
      isLoadingUserInfo: isAuthenticated && userInfo.status === 'loading',
      userInfoFailed: isAuthenticated && userInfo.status === 'failed',
      profilePhotoUrl,
      instance,
      isAdmin,
      hasCrudRole: isAdmin,
      getAccessToken,
      refreshUserInfo: () => setAttempt(n => n + 1),
    };
  }, [isAuthenticated, account, userInfo, profilePhotoUrl, instance, getAccessToken]);
};

const AuthContext = createContext<ReturnType<typeof useAuthState> | null>(null);

/** Looks up the signed-in user once for the whole app, rather than once per component. */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AuthContext.Provider value={useAuthState()}>{children}</AuthContext.Provider>
);

export const useAuthContext = () => {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used within an AuthProvider');
  return auth;
};
