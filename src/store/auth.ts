// src/store/auth.ts
import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type User = {
  id: string;
  email: string;
  displayName?: string;
};

type Session = { token: string; user: User };

const KEY = 'music-room-session';

// SecureStore does not exist on web, so we use localStorage there.
// On the phone, the session is saved encrypted.
const storage = {
  async get(): Promise<string | null> {
    if (Platform.OS === 'web') return localStorage.getItem(KEY);
    return SecureStore.getItemAsync(KEY);
  },
  async set(value: string) {
    if (Platform.OS === 'web') localStorage.setItem(KEY, value);
    else await SecureStore.setItemAsync(KEY, value);
  },
  async remove() {
    if (Platform.OS === 'web') localStorage.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  },
};

type AuthState = {
  token: string | null;
  user: User | null;
  isHydrated: boolean; // true once we finished reading the saved session
  hydrate: () => Promise<void>;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
};

export const useAuth = create<AuthState>((set) => ({
  token: null,
  user: null,
  isHydrated: false,

  hydrate: async () => {
    try {
      const raw = await storage.get();
      if (raw) {
        const session: Session = JSON.parse(raw);
        set({ token: session.token, user: session.user });
      }
    } catch {
      await storage.remove(); // corrupted data: start clean
    } finally {
      set({ isHydrated: true });
    }
  },

  signIn: async (session) => {
    await storage.set(JSON.stringify(session));
    set({ token: session.token, user: session.user });
  },

  signOut: async () => {
    await storage.remove();
    set({ token: null, user: null });
  },
}));