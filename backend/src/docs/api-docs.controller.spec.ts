import { describe, expect, it } from 'vitest';

import { ApiDocsController } from './api-docs.controller.js';

describe('ApiDocsController', () => {
  const controller = new ApiDocsController();

  it('serves the complete OpenAPI 3.0.3 JSON document at /api/docs/openapi.json', () => {
    const spec = controller.getOpenApiJson();

    expect(spec.openapi).toBe('3.0.3');
    expect(spec.info.title).toBe('Music Room API');
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/auth/register',
        '/api/v1/auth/login',
        '/api/v1/auth/42',
        '/api/v1/auth/42/callback',
        '/api/v1/auth/42/exchange',
        '/api/v1/auth/social/42',
        '/api/v1/auth/social/42/link',
        '/api/v1/profiles',
        '/api/v1/profiles/{userId}',
        '/api/v1/friends',
        '/api/v1/friends/users',
        '/api/v1/friends/requests',
        '/api/v1/playlists',
        '/api/v1/playlists/{playlistId}',
        '/api/v1/playlists/{playlistId}/tracks',
        '/api/v1/playlists/{playlistId}/tracks/{trackId}/position',
        '/api/v1/music-events',
        '/api/v1/music-events/{eventId}',
        '/api/v1/music-events/{eventId}/tracks/{trackId}/votes',
        '/api/v1/music-events/{eventId}/state',
        '/api/v1/music-events/{eventId}/playback/advance',
      ]),
    );
    expect(spec['x-realtime-socketio'].namespace).toBe('/realtime');
  });

  it('serves the interactive Swagger UI HTML page at /api/docs', () => {
    const html = controller.getDocsHtml();
    expect(html).toContain('SwaggerUIBundle');
    expect(html).toContain('/api/docs/openapi.json');
  });
});
