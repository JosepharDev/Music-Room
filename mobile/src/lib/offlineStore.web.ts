import { create } from 'zustand';
import { Platform } from 'react-native';
import { useAudioPlayer } from './audioPlayer';
import { getTrendingAudiusTracks } from './audius';

export interface DownloadedTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  duration: number;
  streamUrl: string;
  downloadedAt: string;
  fileSizeMb?: number;
  isObsolete?: boolean;
}

const STORAGE_KEY = 'musicroom_downloaded_tracks';
const DB_NAME = 'musicroom_offline_db';
const STORE_NAME = 'audio_blobs';

function getIndexedDB(): Promise<IDBDatabase | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function saveBlobToStorage(trackId: string, blob: Blob): Promise<boolean> {
  const db = await getIndexedDB();
  if (!db) return false;

  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(blob, trackId);
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onabort = tx.onerror = () => { db.close(); resolve(false); };
  });
}

async function getBlobFromStorage(trackId: string): Promise<Blob | null> {
  const db = await getIndexedDB();
  if (!db) return null;

  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(trackId);
    req.onsuccess = () => resolve(requestResult(req));
    req.onerror = () => resolve(null);
  });
}

function requestResult(req: IDBRequest): Blob | null {
  return req.result || null;
}

async function removeBlobFromStorage(trackId: string): Promise<boolean> {
  const db = await getIndexedDB();
  if (!db) return false;

  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(trackId);
    req.onsuccess = () => resolve(true);
    req.onerror = () => resolve(false);
  });
}

function loadSavedMetadata(): DownloadedTrack[] {
  if (Platform.OS !== 'web') return [];
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveMetadata(tracks: DownloadedTrack[]) {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.localStorage) {
    throw new Error('Browser storage is unavailable');
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
}

interface OfflineState {
  isOnline: boolean;
  isSimulatedOffline: boolean;
  downloadedTracks: DownloadedTrack[];
  downloadingMap: Record<string, boolean>;
  lastSyncAt: string | null;
  activeBlobUrl: string | null;

  setOnline: (online: boolean) => void;
  toggleSimulatedOffline: () => void;
  downloadTrack: (track: {
    id: string;
    title: string;
    artist: string;
    artworkUrl?: string;
    duration: number;
    streamUrl: string;
  }) => Promise<boolean>;
  deleteDownload: (trackId: string) => Promise<void>;
  isDownloaded: (trackId: string) => boolean;
  playDownloadedTrack: (track: DownloadedTrack) => Promise<void>;
  syncDownloads: () => Promise<{ updated: number; obsolete: number }>;
}

export const useOfflineStore = create<OfflineState>((set, get) => {
  const initialOnline =
    Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;

  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.addEventListener === 'function'
  ) {
    window.addEventListener('online', () => {
      set({ isOnline: true });
      get().syncDownloads();
    });
    window.addEventListener('offline', () => {
      set({ isOnline: false });
    });
  }

  return {
    isOnline: initialOnline,
    isSimulatedOffline: false,
    downloadedTracks: loadSavedMetadata(),
    downloadingMap: {},
    lastSyncAt: null,
    activeBlobUrl: null,

    setOnline: (online: boolean) => {
      set({ isOnline: online });
    },

    toggleSimulatedOffline: () => {
      const next = !get().isSimulatedOffline;
      set({ isSimulatedOffline: next });
    },

    downloadTrack: async (track) => {
      if (get().downloadingMap[track.id]) return false;

      set((s) => ({
        downloadingMap: { ...s.downloadingMap, [track.id]: true },
      }));

      try {
        const response = await fetch(track.streamUrl);
        if (!response.ok) throw new Error('Stream fetch failed');

        const blob = await response.blob();
        const sizeMb = Number((blob.size / (1024 * 1024)).toFixed(2));

        if (!await saveBlobToStorage(track.id, blob)) throw new Error('Could not store audio locally');

        const newEntry: DownloadedTrack = {
          id: track.id,
          title: track.title,
          artist: track.artist,
          artworkUrl: track.artworkUrl,
          duration: track.duration,
          streamUrl: track.streamUrl,
          downloadedAt: new Date().toISOString(),
          fileSizeMb: sizeMb,
          isObsolete: false,
        };

        const existing = get().downloadedTracks.filter((t) => t.id !== track.id);
        const updated = [newEntry, ...existing];

        try { saveMetadata(updated); }
        catch (error) { await removeBlobFromStorage(track.id); throw error; }
        set((s) => ({
          downloadedTracks: updated,
          downloadingMap: { ...s.downloadingMap, [track.id]: false },
        }));
        return true;
      } catch (err) {
        console.warn('Failed to download track:', err);
        set((s) => ({
          downloadingMap: { ...s.downloadingMap, [track.id]: false },
        }));
        return false;
      }
    },

    deleteDownload: async (trackId: string) => {
      await removeBlobFromStorage(trackId);
      const remaining = get().downloadedTracks.filter((t) => t.id !== trackId);
      saveMetadata(remaining);
      set({ downloadedTracks: remaining });
    },

    isDownloaded: (trackId: string) => {
      return get().downloadedTracks.some((t) => t.id === trackId);
    },

    playDownloadedTrack: async (track: DownloadedTrack) => {
      const { activeBlobUrl } = get();
      if (
        activeBlobUrl &&
        typeof URL !== 'undefined' &&
        typeof URL.revokeObjectURL === 'function'
      ) {
        URL.revokeObjectURL(activeBlobUrl);
      }

      let playUrl = track.streamUrl;
      const blob = await getBlobFromStorage(track.id);

      if (
        blob &&
        typeof URL !== 'undefined' &&
        typeof URL.createObjectURL === 'function'
      ) {
        playUrl = URL.createObjectURL(blob);
        set({ activeBlobUrl: playUrl });
      }

      await useAudioPlayer.getState().playTrack({
        id: track.id,
        title: track.title,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
        sourceUrl: playUrl,
      });
    },

    syncDownloads: async () => {
      const tracks = get().downloadedTracks;
      if (tracks.length === 0) {
        const now = new Date().toISOString();
        set({ lastSyncAt: now });
        return { updated: 0, obsolete: 0 };
      }

      let updatedCount = 0;
      let obsoleteCount = 0;

      try {
        const fresh = await getTrendingAudiusTracks(30);
        const freshMap = new Map(fresh.map((t) => [t.id, t]));

        const validated = tracks.map((t) => {
          const remote = freshMap.get(t.id);
          if (remote) {
            updatedCount++;
            return {
              ...t,
              streamUrl: remote.sourceUrl,
              isObsolete: false,
            };
          }
          return t;
        });

        saveMetadata(validated);
        const now = new Date().toISOString();
        set({ downloadedTracks: validated, lastSyncAt: now });
        return { updated: updatedCount, obsolete: obsoleteCount };
      } catch {
        const now = new Date().toISOString();
        set({ lastSyncAt: now });
        return { updated: 0, obsolete: 0 };
      }
    },
  };
});
