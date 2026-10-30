import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { File, Paths } from 'expo-file-system';
import { useAudioPlayer } from './audioPlayer';

export interface DownloadedTrack {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  duration: number;
  streamUrl: string;
  localUri?: string;
  downloadedAt: string;
  fileSizeMb?: number;
}

const STORAGE_KEY = 'musicroom_downloaded_tracks';

const storage = {
  get: () => SecureStore.getItemAsync(STORAGE_KEY),
  set: (value: string) => SecureStore.setItemAsync(STORAGE_KEY, value),
};

async function downloadAudioToDisk(
  trackId: string,
  streamUrl: string,
): Promise<{ localUri: string; sizeMb: number }> {
  const targetFile = new File(Paths.document, `track_${trackId}.mp3`);
  const downloaded = await File.downloadFileAsync(streamUrl, targetFile, { idempotent: true });
  const sizeMb = downloaded.size ? Number((downloaded.size / (1024 * 1024)).toFixed(2)) : 3.5;
  return { localUri: downloaded.uri, sizeMb };
}

function removeAudioFromDisk(trackId: string): void {
  try {
    const targetFile = new File(Paths.document, `track_${trackId}.mp3`);
    if (targetFile.exists) {
      targetFile.delete();
    }
  } catch (err) {
    console.warn('[OfflineStore] Failed to delete audio file:', err);
  }
}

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
      const { localUri, sizeMb } = await downloadAudioToDisk(
        track.id,
        track.streamUrl,
      );

      const newEntry: DownloadedTrack = {
        id: track.id,
        title: track.title,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
        duration: track.duration,
        streamUrl: track.streamUrl,
        localUri,
        downloadedAt: new Date().toISOString(),
        fileSizeMb: sizeMb,
      };

      const existing = get().downloadedTracks.filter((t) => t.id !== track.id);
      const updated = [newEntry, ...existing];

      await storage.set(JSON.stringify(updated));
      set((s) => ({
        downloadedTracks: updated,
        downloadingMap: { ...s.downloadingMap, [track.id]: false },
      }));
      return true;
    } catch (err) {
      console.warn('[OfflineStore] Download failed:', err);
      set((s) => ({
        downloadingMap: { ...s.downloadingMap, [track.id]: false },
      }));
      return false;
    }
  },

  deleteDownload: async (trackId: string) => {
    removeAudioFromDisk(trackId);

    const remaining = get().downloadedTracks.filter((t) => t.id !== trackId);
    await storage.set(JSON.stringify(remaining));
    set({ downloadedTracks: remaining });
  },

  isDownloaded: (trackId: string) => {
    return get().downloadedTracks.some((t) => t.id === trackId);
  },

  playDownloadedTrack: async (track: DownloadedTrack) => {
    const audio = useAudioPlayer.getState();
    if (audio.currentTrack?.id === track.id) {
      audio.togglePlayPause();
      return;
    }
    await audio.playTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      artworkUrl: track.artworkUrl,
      sourceUrl: track.localUri || track.streamUrl,
    });
  },
}));

useOfflineStore.getState().loadSavedTracks();
