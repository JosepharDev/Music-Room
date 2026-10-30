import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from '@/api/config';
import { Platform } from 'react-native';

export type User = {
  id: string;
  email: string;
  username: string;
  displayName?: string;
};

type Session = { token: string; refreshToken?: string | null; user: User };

const KEY = 'music-room-session';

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

let storageQueue: Promise<void> = Promise.resolve();
function persist(operation: () => Promise<void>): Promise<void> {
  const next = storageQueue.catch(() => undefined).then(operation);
  storageQueue = next;
  return next;
}

type AuthState = {
  token: string | null;
  refreshToken: string | null;
  user: User | null;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
  setTokens: (token: string, refreshToken: string, previousRefreshToken: string) => Promise<boolean>;
  updateUser: (updates: Partial<User>) => Promise<void>;
};

export const useAuth = create<AuthState>((set, get) => ({
  token: null,
  refreshToken: null,
  user: null,
  isHydrated: false,

  hydrate: async () => {
    try {
      const raw = await storage.get();
      if (raw) {
        const session: Session = JSON.parse(raw);
        set({ token: session.token, refreshToken: session.refreshToken ?? null, user: session.user });
      }
    } catch {
      await storage.remove();
    } finally {
      set({ isHydrated: true });
    }
  },

  signIn: async (session) => {
    set({ token: session.token, refreshToken: session.refreshToken ?? null, user: session.user });
    await persist(() => storage.set(JSON.stringify(session)));
  },

  signOut: async () => {
    const refreshToken = get().refreshToken;
    set({ token: null, refreshToken: null, user: null });
    await persist(() => storage.remove());
    if (refreshToken) {
      try {
        await fetch(`${API_URL}/api/v1/auth/logout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
      } catch {}
    }
  },

  setTokens: async (token, refreshToken, previousRefreshToken) => {
    const user = get().user;
    if (!user || get().refreshToken !== previousRefreshToken) return false;
    set({ token, refreshToken });
    await persist(() => storage.set(JSON.stringify({ token, refreshToken, user })));
    return true;
  },

  updateUser: async (updates) => {
    const currentUser = get().user;
    if (!currentUser) return;
    const updatedUser: User = { ...currentUser, ...updates };
    const currentToken = get().token;
    if (currentToken) {
      const refreshToken = get().refreshToken;
      set({ user: updatedUser });
      await persist(() => storage.set(JSON.stringify({ token: currentToken, refreshToken, user: updatedUser })));
      return;
    }
    set({ user: updatedUser });
  },
}));
