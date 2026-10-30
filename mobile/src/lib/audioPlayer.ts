import { create } from 'zustand';
import { Linking } from 'react-native';

export interface PlayingTrackInfo {
  id?: string;
  title: string;
  artist?: string;
  artworkUrl?: string;
  sourceUrl: string;
}

interface AudioPlayerState {
  currentTrack: PlayingTrackInfo | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
  playTrack: (track: PlayingTrackInfo) => Promise<void>;
  togglePlayPause: () => void;
  pause: () => void;
  resume: () => void;
  seek: (seconds: number) => void;
  stop: () => void;
}

let nativePlayer: any = null;

function loadExpoAudio(): any {
  try {
    return require('expo-audio');
  } catch {
    return null;
  }
}

const ExpoAudio = loadExpoAudio();

if (ExpoAudio?.setAudioModeAsync) {
  try {
    ExpoAudio.setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  } catch {}
}

function getNativePlayer(sourceUrl: string): any {
  if (!ExpoAudio?.createAudioPlayer) return null;

  try {
    if (nativePlayer) {
      nativePlayer.replace(sourceUrl);
      return nativePlayer;
    }

    nativePlayer = ExpoAudio.createAudioPlayer(sourceUrl);

    nativePlayer.addListener('playbackStatusUpdate', (status: any) => {
      useAudioPlayer.setState({
        isPlaying: !!status.playing,
        isLoading: !!status.isBuffering,
        currentTime: Math.floor(status.currentTime || 0),
        duration: Math.floor(status.duration || 0),
        error: null,
      });

      if (status.didJustFinish) {
        useAudioPlayer.setState({ isPlaying: false, currentTime: 0 });
      }
    });

    return nativePlayer;
  } catch {
    return null;
  }
}

export const useAudioPlayer = create<AudioPlayerState>((set, get) => ({
  currentTrack: null,
  isPlaying: false,
  isLoading: false,
  currentTime: 0,
  duration: 0,
  error: null,

  playTrack: async (track: PlayingTrackInfo) => {
    set({
      currentTrack: track,
      isPlaying: false,
      isLoading: true,
      currentTime: 0,
      duration: 0,
      error: null,
    });

    const player = getNativePlayer(track.sourceUrl);
    if (player) {
      try {
        player.play();
      } catch {
        set({ isLoading: false, error: 'Playback failed on device' });
      }
    } else {
      Linking.openURL(track.sourceUrl).catch(() => {});
      set({
        isLoading: false,
        isPlaying: true,
        error: 'Streaming externally (compile APK with expo-audio for in-app audio)',
      });
    }
  },

  togglePlayPause: () => {
    if (nativePlayer) {
      if (get().isPlaying) {
        nativePlayer.pause();
      } else {
        nativePlayer.play();
      }
    }
  },

  pause: () => {
    if (nativePlayer) nativePlayer.pause();
  },

  resume: () => {
    if (nativePlayer && !get().isPlaying) {
      nativePlayer.play();
    }
  },

  seek: (seconds: number) => {
    if (nativePlayer && Number.isFinite(seconds)) {
      nativePlayer.seekTo(seconds).catch(() => {});
      set({ currentTime: Math.floor(seconds) });
    }
  },

  stop: () => {
    if (nativePlayer) {
      try {
        nativePlayer.pause();
        nativePlayer.seekTo(0).catch(() => {});
      } catch {}
    }
    set({
      currentTrack: null,
      isPlaying: false,
      isLoading: false,
      currentTime: 0,
      duration: 0,
      error: null,
    });
  },
}));
