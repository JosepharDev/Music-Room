import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type User = {
  id: string;
  email: string;
  username: string;
  displayName?: string;
};

type Session = { token: string; user: User };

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

type AuthState = {
  token: string | null;
  user: User | null;
  isHydrated: boolean; 
  hydrate: () => Promise<void>;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
};

export const useAuth = create<AuthState>((set, get) => ({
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
      await storage.remove();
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

  updateUser: async (updates) => {
    const currentUser = get().user;
    if (!currentUser) return;
    const updatedUser: User = { ...currentUser, ...updates };
    const currentToken = get().token;
    if (currentToken) {
      await storage.set(JSON.stringify({ token: currentToken, user: updatedUser }));
    }
    set({ user: updatedUser });
  },
}));
