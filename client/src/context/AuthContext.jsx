import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getError } from '../services/api.js';

const AuthContext = createContext(null);
const initial = { organization: null, loading: true, error: '' };

export function AuthProvider({ children }) {
  const [session, setSession] = useState(initial);

  const restore = useCallback(async (signal) => {
    setSession(initial);
    try {
      const organization = await api.get('/auth/me', { signal });
      if (!signal?.aborted) setSession({ organization, loading: false, error: '' });
    } catch (error) {
      if (signal?.aborted) return;
      const message = error.response?.status === 401 ? '' : getError(error).message;
      setSession({ organization: null, loading: false, error: message });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const clear = () => setSession({ organization: null, loading: false, error: '' });
    window.addEventListener('eventflow:unauthorized', clear);
    restore(controller.signal);
    return () => {
      controller.abort();
      window.removeEventListener('eventflow:unauthorized', clear);
    };
  }, [restore]);

  function setOrganization(organization) {
    setSession({ organization, loading: false, error: '' });
    return organization;
  }

  const value = {
    ...session,
    restore,
    async login(values) { return setOrganization(await api.post('/auth/login', values)); },
    async signUp(data) { return setOrganization(await api.post('/auth/signup', data)); },
    async updateProfile(data) { return setOrganization(await api.patch('/organization/profile', data)); },
    async logout() { await api.post('/auth/logout'); setOrganization(null); },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
