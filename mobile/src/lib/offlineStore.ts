import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { useAudioPlayer } from './audioPlayer';

export interface DownloadedTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  duration: number;
  streamUrl: string;
  downloadedAt: string;
  fileSizeMb?: number;
}

const STORAGE_KEY = 'musicroom_downloaded_tracks';

const storage = {
  get: () => SecureStore.getItemAsync(STORAGE_KEY),
  set: (value: string) => SecureStore.setItemAsync(STORAGE_KEY, value),
};

interface OfflineState {
  isOnline: boolean;
  downloadedTracks: DownloadedTrack[];
  downloadingMap: Record<string, boolean>;

  setOnline: (online: boolean) => void;
  loadSavedTracks: () => Promise<void>;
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
}

export const useOfflineStore = create<OfflineState>((set, get) => ({
  isOnline: true,
  downloadedTracks: [],
  downloadingMap: {},

  setOnline: (online: boolean) => {
    set({ isOnline: online });
  },

  loadSavedTracks: async () => {
    try {
      const raw = await storage.get();
      if (raw) {
        set({ downloadedTracks: JSON.parse(raw) });
      }
    } catch {}
  },

  downloadTrack: async (track) => {
    if (get().downloadingMap[track.id]) return false;

    set((s) => ({
      downloadingMap: { ...s.downloadingMap, [track.id]: true },
    }));

    try {
      const newEntry: DownloadedTrack = {
        id: track.id,
        title: track.title,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
        duration: track.duration,
        streamUrl: track.streamUrl,
        downloadedAt: new Date().toISOString(),
        fileSizeMb: Number(((track.duration * 128 * 1024) / (8 * 1024 * 1024)).toFixed(1)) || 3.5,
      };

      const existing = get().downloadedTracks.filter((t) => t.id !== track.id);
      const updated = [newEntry, ...existing];

      await storage.set(JSON.stringify(updated));
      set((s) => ({
        downloadedTracks: updated,
        downloadingMap: { ...s.downloadingMap, [track.id]: false },
      }));
      return true;
    } catch {
      set((s) => ({
        downloadingMap: { ...s.downloadingMap, [track.id]: false },
      }));
      return false;
    }
  },

  deleteDownload: async (trackId: string) => {
    const remaining = get().downloadedTracks.filter((t) => t.id !== trackId);
    await storage.set(JSON.stringify(remaining));
    set({ downloadedTracks: remaining });
  },

  isDownloaded: (trackId: string) => {
    return get().downloadedTracks.some((t) => t.id === trackId);
  },

  playDownloadedTrack: async (track: DownloadedTrack) => {
    await useAudioPlayer.getState().playTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      artworkUrl: track.artworkUrl,
      sourceUrl: track.streamUrl,
    });
  },
}));

useOfflineStore.getState().loadSavedTracks();
