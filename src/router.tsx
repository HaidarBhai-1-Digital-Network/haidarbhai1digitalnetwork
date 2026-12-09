/**
 * Lightweight Client-Side Router for SPA Navigation
 * Haidar Bhai 1 Digital Network
 */

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export interface RouteContextType {
  path: string;
  search: string;
  params: Record<string, string>;
  query: Record<string, string>;
  navigate: (to: string) => void;
}

const RouteContext = createContext<RouteContextType>({
  path: '/',
  search: '',
  params: {},
  query: {},
  navigate: () => {},
});

export function parseQueryParams(searchStr: string): Record<string, string> {
  const query: Record<string, string> = {};
  const params = new URLSearchParams(searchStr);
  params.forEach((value, key) => {
    query[key] = value;
  });
  return query;
}

export function matchPath(pattern: string, pathname: string): { matches: boolean; params: Record<string, string> } {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);

  if (patternParts.length !== pathParts.length) {
    return { matches: false, params: {} };
  }

  const params: Record<string, string> = {};

  for (let i = 0; i < patternParts.length; i++) {
    const p = patternParts[i];
    const actual = pathParts[i];

    if (p.startsWith(':')) {
      const paramName = p.slice(1);
      params[paramName] = decodeURIComponent(actual);
    } else if (p !== actual) {
      return { matches: false, params: {} };
    }
  }

  return { matches: true, params };
}

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentLocation, setCurrentLocation] = useState(() => ({
    path: window.location.pathname || '/',
    search: window.location.search || '',
  }));

  const navigate = useCallback((to: string) => {
    const [withoutHash, hash] = to.split('#');
    const [rawPath, rawSearch] = (withoutHash || '/').split('?');
    const normalizedPath = rawPath || '/';
    const normalizedSearch = rawSearch ? `?${rawSearch}` : '';

    if (normalizedPath + normalizedSearch !== window.location.pathname + window.location.search || hash) {
      window.history.pushState({}, '', to);
      setCurrentLocation({
        path: normalizedPath,
        search: normalizedSearch,
      });
    }

    if (hash) {
      window.setTimeout(() => {
        const el = document.getElementById(hash);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentLocation({
        path: window.location.pathname || '/',
        search: window.location.search || '',
      });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const query = parseQueryParams(currentLocation.search);

  return (
    <RouteContext.Provider
      value={{
        path: currentLocation.path,
        search: currentLocation.search,
        params: {},
        query,
        navigate,
      }}
    >
      {children}
    </RouteContext.Provider>
  );
};

export function useRouter() {
  return useContext(RouteContext);
}

export function useNavigate() {
  return useContext(RouteContext).navigate;
}

export const Link: React.FC<{
  to: string;
  className?: string;
  children: React.ReactNode;
  title?: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}> = ({ to, className, children, title, onClick }) => {
  const { navigate } = useRouter();

  return (
    <a
      href={to}
      title={title}
      className={className}
      onClick={(e) => {
        if (onClick) onClick(e);
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
};
