import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const TOKEN_KEY = 'dawa-token';
const AuthContext = createContext(null);

// Read the user's details out of the JWT (the middle part is base64 JSON)
function decodeToken(token) {
  try {
    const payload = JSON.parse(
      atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')),
    );
    if (payload.exp && payload.exp * 1000 < Date.now()) return null; // expired
    return { id: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

function readToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  return token && decodeToken(token) ? token : null;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readToken);

  const login = useCallback((newToken) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }, []);

  // api.js announces a rejected token, and we sign the user out
  useEffect(() => {
    window.addEventListener('auth:expired', logout);
    return () => window.removeEventListener('auth:expired', logout);
  }, [logout]);

  const value = useMemo(
    () => ({ token, user: token ? decodeToken(token) : null, login, logout }),
    [token, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}