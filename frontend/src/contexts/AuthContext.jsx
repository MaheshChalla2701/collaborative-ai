import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, firebaseConfigured } from '../firebase';
import { api } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(firebaseConfigured);
  const [userSettings, setUserSettings] = useState(() => {
    try {
      const raw = localStorage.getItem('collaborative_ai_user_settings');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  // Load user settings from backend (Firestore) when user logs in
  const loadUserSettings = useCallback(async (user) => {
    if (!user) {
      setUserSettings(null);
      return;
    }
    try {
      const token = await user.getIdToken();
      const settings = await api.getUserSettings(token);
      setUserSettings(settings);
    } catch (err) {
      console.warn('Could not load user settings:', err);
      setUserSettings(prev => prev || { keys: {}, workspace_defaults: {}, council_models: [], master_model: null });
    }
  }, []);

  useEffect(() => {
    if (!firebaseConfigured) {
      setLoading(false);
      return undefined;
    }

    // Safety watchdog: Under no circumstances should loading stay true for more than 2.5s
    const watchdogTimer = setTimeout(() => {
      setLoading(false);
    }, 2500);

    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(
        auth,
        (user) => {
          clearTimeout(watchdogTimer);
          setCurrentUser(user);
          if (user) {
            // Race loading settings with a 1.5s timeout to ensure prompt UI availability
            Promise.race([
              loadUserSettings(user),
              new Promise(resolve => setTimeout(resolve, 1500)),
            ]).finally(() => {
              setLoading(false);
            });
          } else {
            setLoading(false);
          }
        },
        (error) => {
          clearTimeout(watchdogTimer);
          console.error('Firebase auth initialization failed:', error);
          setCurrentUser(null);
          setLoading(false);
        }
      );
    } catch (error) {
      clearTimeout(watchdogTimer);
      console.error('Firebase auth initialization failed:', error);
      setCurrentUser(null);
      setLoading(false);
    }

    return () => {
      clearTimeout(watchdogTimer);
      unsubscribe();
    };
  }, [loadUserSettings]);

  const getIdToken = useCallback(async () => {
    if (!currentUser) throw new Error('Not authenticated');
    return currentUser.getIdToken();
  }, [currentUser]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setCurrentUser(null);
    setUserSettings(null);
  }, []);

  const refreshSettings = useCallback(() => loadUserSettings(currentUser), [currentUser, loadUserSettings]);

  return (
    <AuthContext.Provider value={{
      currentUser,
      loading,
      userSettings,
      getIdToken,
      signOut,
      refreshSettings,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
