import { create } from 'zustand';
import { Platform, Linking } from 'react-native';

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
let webAudio: HTMLAudioElement | null = null;

function loadExpoAudio(): any {
  try {
    return require('expo-audio');
  } catch {
    return null;
  }
}

const ExpoAudio = loadExpoAudio();

if (Platform.OS !== 'web' && ExpoAudio?.setAudioModeAsync) {
  try {
    ExpoAudio.setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  } catch {}
}

function getWebAudio(): HTMLAudioElement | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;

  if (!webAudio) {
    webAudio = new window.Audio();
    webAudio.preload = 'auto';

    webAudio.addEventListener('play', () => {
      useAudioPlayer.setState({ isPlaying: true, isLoading: false, error: null });
    });

    webAudio.addEventListener('pause', () => {
      useAudioPlayer.setState({ isPlaying: false, isLoading: false });
    });

    webAudio.addEventListener('waiting', () => {
      useAudioPlayer.setState({ isLoading: true });
    });

    webAudio.addEventListener('playing', () => {
      useAudioPlayer.setState({ isPlaying: true, isLoading: false });
    });

    webAudio.addEventListener('timeupdate', () => {
      if (webAudio) {
        useAudioPlayer.setState({
          currentTime: Math.floor(webAudio.currentTime),
          duration: Math.floor(webAudio.duration || 0),
        });
      }
    });

    webAudio.addEventListener('loadedmetadata', () => {
      if (webAudio) {
        useAudioPlayer.setState({
          duration: Math.floor(webAudio.duration || 0),
          isLoading: false,
        });
      }
    });

    webAudio.addEventListener('ended', () => {
      useAudioPlayer.setState({ isPlaying: false, currentTime: 0 });
    });

    webAudio.addEventListener('error', () => {
      useAudioPlayer.setState({
        isPlaying: false,
        isLoading: false,
        error: 'Unable to stream this audio track',
      });
    });
  }

  return webAudio;
}

function getNativePlayer(sourceUrl: string): any {
  if (Platform.OS === 'web' || !ExpoAudio?.createAudioPlayer) return null;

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
    const current = get().currentTrack;

    if (Platform.OS === 'web') {
      const audio = getWebAudio();
      if (current?.sourceUrl === track.sourceUrl && audio) {
        if (get().isPlaying) {
          audio.pause();
        } else {
          try {
            await audio.play();
          } catch {
            set({ error: 'Playback prevented by browser policy' });
          }
        }
        return;
      }

      set({
        currentTrack: track,
        isPlaying: false,
        isLoading: true,
        currentTime: 0,
        duration: 0,
        error: null,
      });

      if (audio) {
        audio.pause();
        audio.src = track.sourceUrl;
        audio.load();
        try {
          await audio.play();
        } catch {
          set({ isLoading: false, error: 'Playback prevented by browser policy' });
        }
      }
      return;
    }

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
    if (Platform.OS === 'web') {
      const audio = getWebAudio();
      if (!audio) return;
      if (get().isPlaying) {
        audio.pause();
      } else {
        audio.play().catch(() => set({ error: 'Playback failed' }));
      }
      return;
    }

    if (nativePlayer) {
      if (get().isPlaying) {
        nativePlayer.pause();
      } else {
        nativePlayer.play();
      }
    }
  },

  pause: () => {
    if (Platform.OS === 'web') {
      const audio = getWebAudio();
      if (audio) audio.pause();
      return;
    }
    if (nativePlayer) nativePlayer.pause();
  },

  resume: () => {
    if (Platform.OS === 'web') {
      const audio = getWebAudio();
      if (audio && !get().isPlaying) {
        audio.play().catch(() => {});
      }
      return;
    }
    if (nativePlayer && !get().isPlaying) {
      nativePlayer.play();
    }
  },

  seek: (seconds: number) => {
    if (Platform.OS === 'web') {
      const audio = getWebAudio();
      if (audio && Number.isFinite(seconds)) {
        audio.currentTime = seconds;
        set({ currentTime: Math.floor(seconds) });
      }
      return;
    }
    if (nativePlayer && Number.isFinite(seconds)) {
      nativePlayer.seekTo(seconds).catch(() => {});
      set({ currentTime: Math.floor(seconds) });
    }
  },

  stop: () => {
    if (Platform.OS === 'web') {
      const audio = getWebAudio();
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.src = '';
      }
    }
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
