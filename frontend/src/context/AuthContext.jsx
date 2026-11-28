import { createContext, useContext, useState } from 'react';
import * as authService from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });

  function saveSession(authResponse) {
    const { token, ...userInfo } = authResponse;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userInfo));
    setUser(userInfo);
  }

  async function login(credentials) {
    const data = await authService.login(credentials);
    saveSession(data);
    return data;
  }

  /** Email sign-ups get no token until the emailed code is confirmed (data.emailVerificationRequired). */
  async function register(payload) {
    const data = await authService.register(payload);
    if (data.token) saveSession(data);
    return data;
  }

  async function verifyEmail(email, code) {
    const data = await authService.verifyEmail(email, code);
    saveSession(data);
    return data;
  }

  async function googleLogin(idToken, role) {
    const data = await authService.googleLogin(idToken, role);
    saveSession(data);
    return data;
  }

  async function logout() {
    try {
      await authService.logout();
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
    }
  }

  /** Merges fields (e.g. a new fullName) into the stored user without logging in again. */
  function updateUser(patch) {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      localStorage.setItem('user', JSON.stringify(next));
      return next;
    });
  }

  return (
    <AuthContext.Provider value={{ user, login, register, verifyEmail, googleLogin, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
