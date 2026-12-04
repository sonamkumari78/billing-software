import { createContext, useContext, useState } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Load saved login (so refresh doesn't log you out)
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const [workspaces, setWorkspaces] = useState(() => JSON.parse(localStorage.getItem('workspaces') || '[]'));

  async function login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    const { token, user, workspaces } = res.data;

    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('workspaces', JSON.stringify(workspaces));

    setUser(user);
    setWorkspaces(workspaces);
    return { user, workspaces };
  }

  function logout() {
    localStorage.clear();
    setUser(null);
    setWorkspaces([]);
  }

  return (
    <AuthContext.Provider value={{ user, workspaces, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Use this in any page: const { user, logout } = useAuth();
export function useAuth() {
  return useContext(AuthContext);
}