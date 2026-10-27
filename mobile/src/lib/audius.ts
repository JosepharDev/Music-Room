export interface AudiusTrack {
  id: string;
  title: string;
  artist: string;
  durationSeconds: number;
  sourceUrl: string;
  artworkUrl?: string;
  genre?: string;
}

const AUDIUS_DISCOVERY_NODES = [
  'https://discoveryprovider.audius.co',
  'https://audius-discovery-1.altego.net',
  'https://audius-discovery-2.altego.net',
];

const APP_NAME = 'musicroom';
const AUDIUS_API_KEY = process.env.EXPO_PUBLIC_AUDIUS_API_KEY || '';
const API_KEY_PARAM = AUDIUS_API_KEY ? `&api_key=${encodeURIComponent(AUDIUS_API_KEY)}` : '';

function mapItemToAudiusTrack(item: any): AudiusTrack | null {
  if (!item || !item.id || !item.title) return null;

  const durationSeconds = typeof item.duration === 'number' && item.duration > 0
    ? Math.round(item.duration)
    : 180;

  const artist = item.user?.name || item.user?.handle || 'Unknown Artist';
  const artworkUrl =
    item.artwork?.['480x480'] ||
    item.artwork?.['150x150'] ||
    item.artwork?.['1000x1000'] ||
    undefined;

  const streamUrl = `https://discoveryprovider.audius.co/v1/tracks/${item.id}/stream?app_name=${APP_NAME}${API_KEY_PARAM}`;

  return {
    id: String(item.id),
    title: String(item.title).trim(),
    artist: String(artist).trim(),
    durationSeconds,
    sourceUrl: streamUrl,
    artworkUrl,
    genre: item.genre || undefined,
  };
}

export async function searchAudiusTracks(query: string, limit = 20): Promise<AudiusTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  for (const node of AUDIUS_DISCOVERY_NODES) {
    try {
      const url = `${node}/v1/tracks/search?query=${encodeURIComponent(trimmed)}&limit=${limit}&app_name=${APP_NAME}${API_KEY_PARAM}`;
      const res = await fetch(url);
      if (!res.ok) continue;

      const json = await res.json();
      const items: any[] = json?.data || [];
      return items
        .map(mapItemToAudiusTrack)
        .filter((t): t is AudiusTrack => t !== null && t.title.length > 0);
    } catch {
      continue;
    }
  }

  return [];
}

export async function getTrendingAudiusTracks(limit = 15): Promise<AudiusTrack[]> {
  for (const node of AUDIUS_DISCOVERY_NODES) {
    try {
      const url = `${node}/v1/tracks/trending?limit=${limit}&app_name=${APP_NAME}${API_KEY_PARAM}`;
      const res = await fetch(url);
      if (!res.ok) continue;

      const json = await res.json();
      const items: any[] = json?.data || [];
      return items
        .map(mapItemToAudiusTrack)
        .filter((t): t is AudiusTrack => t !== null && t.title.length > 0);
    } catch {
      continue;
    }
  }

  return [];
}
