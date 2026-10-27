import * as Location from 'expo-location';
import type { MusicEvent } from '@/api/events';

export interface UserCoordinates {
  latitude: number;
  longitude: number;
}

export interface GeoTemporalStatus {
  isGeoTemporal: boolean;
  timeActive: boolean;
  timeMessage: string;
  distanceKm: number | null;
  radiusKm: number | null;
  isWithinRadius: boolean;
  canVote: boolean;
  statusMessage: string;
}

/**
 * Requests device foreground location permission.
 */
export async function requestLocationPermission(): Promise<boolean> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
  } catch (err) {
    console.warn('[Location] Failed to request location permission:', err);
    return false;
  }
}

/**
 * Obtains the device's current GPS coordinates with balanced accuracy.
 */
export async function getUserLocation(): Promise<UserCoordinates | null> {
  try {
    const hasPermission = await requestLocationPermission();
    if (!hasPermission) {
      return null;
    }

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    };
  } catch (err) {
    console.warn('[Location] Failed to get user position:', err);
    return null;
  }
}

/**
 * Calculates great-circle distance between two GPS coordinates using the Haversine formula.
 * Mirrors the exact backend calculation in kilometers.
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) *
      Math.cos(radians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

/**
 * Formats a distance in kilometers into a human-friendly string (meters or kilometers).
 */
export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(2)} km`;
}

/**
 * Evaluates whether the user satisfies both the spatial (geofence) and
 * temporal (time window) requirements for a GEO_TEMPORAL event.
 */
export function getGeoTemporalStatus(
  event: MusicEvent,
  userCoords: UserCoordinates | null,
): GeoTemporalStatus {
  if (event.votingLicense !== 'GEO_TEMPORAL') {
    return {
      isGeoTemporal: false,
      timeActive: true,
      timeMessage: 'Open for voting',
      distanceKm: null,
      radiusKm: null,
      isWithinRadius: true,
      canVote: true,
      statusMessage: 'Voting is active',
    };
  }

  const now = new Date();
  const startsAt = event.votingStartsAt ? new Date(event.votingStartsAt) : null;
  const endsAt = event.votingEndsAt ? new Date(event.votingEndsAt) : null;

  let timeActive = true;
  let timeMessage = 'Voting window open';

  if (startsAt && now < startsAt) {
    timeActive = false;
    timeMessage = `Starts at ${startsAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } else if (endsAt && now > endsAt) {
    timeActive = false;
    timeMessage = `Closed at ${endsAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } else if (endsAt) {
    timeMessage = `Open until ${endsAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }

  const venueLat = event.latitude;
  const venueLon = event.longitude;
  const radiusKm = event.radiusKm ?? 0.5;

  let distanceKm: number | null = null;
  let isWithinRadius = false;

  if (
    venueLat != null &&
    venueLon != null &&
    userCoords != null
  ) {
    distanceKm = calculateHaversineDistanceKm(
      userCoords.latitude,
      userCoords.longitude,
      venueLat,
      venueLon,
    );
    isWithinRadius = distanceKm <= radiusKm;
  }

  const canVote = timeActive && isWithinRadius;

  let statusMessage = '';
  if (!timeActive) {
    statusMessage = timeMessage;
  } else if (!userCoords) {
    statusMessage = 'GPS location required to vote in this venue';
  } else if (isWithinRadius) {
    statusMessage = `In venue area (${formatDistance(distanceKm!)} away / ${formatDistance(radiusKm)} limit)`;
  } else {
    statusMessage = `Outside venue (${formatDistance(distanceKm!)} away — limit is ${formatDistance(radiusKm)})`;
  }

  return {
    isGeoTemporal: true,
    timeActive,
    timeMessage,
    distanceKm,
    radiusKm,
    isWithinRadius,
    canVote,
    statusMessage,
  };
}
