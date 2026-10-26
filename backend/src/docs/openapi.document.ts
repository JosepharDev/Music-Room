export function buildOpenApiDocument() {
  const bearerAuth = [{ bearerAuth: [] }];
  const uuidParam = (name: string, description: string) => ({
    name,
    in: 'path',
    required: true,
    description,
    schema: { type: 'string', format: 'uuid' },
  });

  const jsonBody = (schema: Record<string, unknown>, required = true) => ({
    required,
    content: {
      'application/json': { schema },
    },
  });

  const stdResponses = (successCode: '200' | '201', description: string) => ({
    [successCode]: { description },
    '400': { description: 'Validation error (`VALIDATION_ERROR`)' },
    '401': { description: 'Missing or invalid Bearer token (`UNAUTHORIZED`)' },
    '429': { description: 'Rate limit exceeded (`RATE_LIMIT_EXCEEDED`)' },
  });

  return {
    openapi: '3.0.3',
    info: {
      title: 'Music Room API',
      version: '1.0.0',
      description:
        'Complete REST & Realtime Socket.IO API for Music Room: Authentication (Email/Password, Google, Facebook, 42 Intra OAuth), User Profiles & Privacy (PUBLIC/FRIENDS/PRIVATE), Friends System, Collaborative Playlist Editor, Music Track Vote (Rooms, Geo-Temporal/Invited/Open Voting, Playback Queue), and Realtime Socket.IO (`/realtime`).',
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Local Development Server',
      },
    ],
    tags: [
      { name: 'Auth', description: 'Registration, login, OTP password reset, and OAuth (Google, Facebook, 42 Intra)' },
      { name: 'Profiles', description: 'User profile management and PUBLIC / FRIENDS / PRIVATE visibility filtering' },
      { name: 'Friends', description: 'User search, friend requests, acceptance, rejection, cancellation, and unfriending' },
      { name: 'Playlists', description: 'Collaborative Playlist Editor with PUBLIC/PRIVATE visibility, OPEN/INVITED_ONLY licenses, and versioned track reordering' },
      { name: 'MusicEvents', description: 'Music Track Vote rooms, OPEN/INVITED_ONLY/GEO_TEMPORAL voting licenses, ranked queue, and playback state' },
      { name: 'Realtime', description: 'Socket.IO `/realtime` namespace commands (`playlist:join`, `event:join`) and push invalidation events' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: '15-minute JWT access token issued by `/api/v1/auth/*`',
        },
      },
    },
    paths: {
      '/api/v1/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register a new account with email, username, and password',
          requestBody: jsonBody({
            type: 'object',
            required: ['email', 'username', 'password'],
            properties: {
              email: { type: 'string', format: 'email' },
              username: { type: 'string', minLength: 3, maxLength: 30 },
              password: { type: 'string', minLength: 8, maxLength: 72 },
            },
          }),
          responses: stdResponses('201', 'User registered and verification email sent'),
        },
      },
      '/api/v1/auth/verify-email': {
        post: {
          tags: ['Auth'],
          summary: 'Verify email address using 6-digit verification code',
          requestBody: jsonBody({
            type: 'object',
            required: ['email', 'code'],
            properties: {
              email: { type: 'string', format: 'email' },
              code: { type: 'string', example: '123456' },
            },
          }),
          responses: stdResponses('200', 'Email verified'),
        },
      },
      '/api/v1/auth/resend-verification': {
        post: {
          tags: ['Auth'],
          summary: 'Resend 6-digit email verification code',
          requestBody: jsonBody({
            type: 'object',
            required: ['email'],
            properties: { email: { type: 'string', format: 'email' } },
          }),
          responses: stdResponses('200', 'Verification code resent if account is unverified'),
        },
      },
      '/api/v1/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Sign in with email and password',
          requestBody: jsonBody({
            type: 'object',
            required: ['email', 'password'],
            properties: {
              email: { type: 'string', format: 'email' },
              password: { type: 'string' },
            },
          }),
          responses: stdResponses('200', 'Returns accessToken, refreshToken, expiresIn, and user'),
        },
      },
      '/api/v1/auth/refresh': {
        post: {
          tags: ['Auth'],
          summary: 'Rotate refresh token and issue a new access token',
          requestBody: jsonBody({
            type: 'object',
            required: ['refreshToken'],
            properties: { refreshToken: { type: 'string' } },
          }),
          responses: stdResponses('200', 'Returns rotated tokens'),
        },
      },
      '/api/v1/auth/logout': {
        post: {
          tags: ['Auth'],
          summary: 'Revoke refresh token session',
          requestBody: jsonBody({
            type: 'object',
            required: ['refreshToken'],
            properties: { refreshToken: { type: 'string' } },
          }),
          responses: stdResponses('200', 'Session revoked'),
        },
      },
      '/api/v1/auth/forgot-password': {
        post: {
          tags: ['Auth'],
          summary: 'Request a 6-digit OTP password reset code by email',
          requestBody: jsonBody({
            type: 'object',
            required: ['email'],
            properties: { email: { type: 'string', format: 'email' } },
          }),
          responses: stdResponses('200', 'Reset OTP sent if account exists'),
        },
      },
      '/api/v1/auth/reset-password': {
        post: {
          tags: ['Auth'],
          summary: 'Reset password using email and 6-digit OTP code',
          requestBody: jsonBody({
            type: 'object',
            required: ['email', 'code', 'newPassword'],
            properties: {
              email: { type: 'string', format: 'email' },
              code: { type: 'string', example: '123456' },
              newPassword: { type: 'string', minLength: 8, maxLength: 72 },
            },
          }),
          responses: stdResponses('200', 'Password updated and existing sessions revoked'),
        },
      },
      '/api/v1/auth/me': {
        get: {
          tags: ['Auth'],
          security: bearerAuth,
          summary: 'Get current authenticated user account',
          responses: stdResponses('200', 'Returns current user'),
        },
      },
      '/api/v1/auth/add-email': {
        post: {
          tags: ['Auth'],
          security: bearerAuth,
          summary: 'Attach an email to a social account that registered without one',
          requestBody: jsonBody({
            type: 'object',
            required: ['email'],
            properties: { email: { type: 'string', format: 'email' } },
          }),
          responses: stdResponses('200', 'Email attached and verification code sent'),
        },
      },
      '/api/v1/auth/google': {
        get: {
          tags: ['Auth'],
          summary: 'Start Google OAuth PKCE browser flow',
          parameters: [
            { name: 'code_challenge', in: 'query', required: true, schema: { type: 'string' } },
            { name: 'mobile_state', in: 'query', required: true, schema: { type: 'string' } },
            { name: 'redirect_uri', in: 'query', required: false, schema: { type: 'string' } },
          ],
          responses: { '302': { description: 'Redirects to Google OAuth consent screen' } },
        },
      },
      '/api/v1/auth/google/callback': {
        get: {
          tags: ['Auth'],
          summary: 'Google OAuth callback issuing one-time PKCE login code',
          responses: { '302': { description: 'Redirects back to mobile redirect_uri with code and state' } },
        },
      },
      '/api/v1/auth/google/exchange': {
        post: {
          tags: ['Auth'],
          summary: 'Exchange one-time Google PKCE login code + codeVerifier for JWT session',
          requestBody: jsonBody({
            type: 'object',
            required: ['code', 'codeVerifier'],
            properties: {
              code: { type: 'string' },
              codeVerifier: { type: 'string' },
            },
          }),
          responses: stdResponses('200', 'Returns accessToken, refreshToken, expiresIn, and user'),
        },
      },
      '/api/v1/auth/social/google': {
        post: {
          tags: ['Auth'],
          summary: 'Sign in directly with a Google ID token',
          requestBody: jsonBody({
            type: 'object',
            required: ['idToken'],
            properties: { idToken: { type: 'string' } },
          }),
          responses: stdResponses('200', 'Returns JWT session'),
        },
      },
      '/api/v1/auth/social/google/link': {
        post: {
          tags: ['Auth'],
          security: bearerAuth,
          summary: 'Link a Google account to the authenticated user',
          requestBody: jsonBody({
            type: 'object',
            required: ['idToken'],
            properties: { idToken: { type: 'string' } },
          }),
          responses: stdResponses('200', 'Google account linked'),
        },
      },
      '/api/v1/auth/social/facebook': {
        post: {
          tags: ['Auth'],
          summary: 'Sign in with Facebook accessToken or authorization code',
          requestBody: jsonBody({
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              code: { type: 'string' },
              redirectUri: { type: 'string' },
              codeVerifier: { type: 'string' },
            },
          }),
          responses: stdResponses('200', 'Returns JWT session'),
        },
      },
      '/api/v1/auth/social/facebook/link': {
        post: {
          tags: ['Auth'],
          security: bearerAuth,
          summary: 'Link a Facebook account to the authenticated user',
          requestBody: jsonBody({
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              code: { type: 'string' },
              redirectUri: { type: 'string' },
              codeVerifier: { type: 'string' },
            },
          }),
          responses: stdResponses('200', 'Facebook account linked'),
        },
      },
      '/api/v1/auth/42': {
        get: {
          tags: ['Auth'],
          summary: 'Start 42 Intra OAuth PKCE sign-in flow',
          parameters: [
            { name: 'code_challenge', in: 'query', required: true, schema: { type: 'string' } },
            { name: 'mobile_state', in: 'query', required: true, schema: { type: 'string' } },
            { name: 'redirect_uri', in: 'query', required: false, schema: { type: 'string' } },
          ],
          responses: { '302': { description: 'Redirects to 42 Intra authorize endpoint' } },
        },
      },
      '/api/v1/auth/42/callback': {
        get: {
          tags: ['Auth'],
          summary: '42 Intra OAuth callback (verifies CSRF state and issues PKCE login code)',
          responses: { '302': { description: 'Redirects to mobile app with code and state' } },
        },
      },
      '/api/v1/auth/42/exchange': {
        post: {
          tags: ['Auth'],
          summary: 'Exchange one-time 42 PKCE login code + codeVerifier for JWT session',
          requestBody: jsonBody({
            type: 'object',
            required: ['code', 'codeVerifier'],
            properties: {
              code: { type: 'string' },
              codeVerifier: { type: 'string' },
            },
          }),
          responses: stdResponses('200', 'Returns JWT session'),
        },
      },
      '/api/v1/auth/social/42': {
        post: {
          tags: ['Auth'],
          summary: 'Sign in directly with a 42 Intra accessToken or authorization code',
          requestBody: jsonBody({
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              code: { type: 'string' },
              redirectUri: { type: 'string' },
            },
          }),
          responses: stdResponses('200', 'Returns JWT session'),
        },
      },
      '/api/v1/auth/social/42/link': {
        post: {
          tags: ['Auth'],
          security: bearerAuth,
          summary: 'Link a 42 Intra account to the authenticated user',
          requestBody: jsonBody({
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              code: { type: 'string' },
              redirectUri: { type: 'string' },
            },
          }),
          responses: stdResponses('200', '42 Intra account linked'),
        },
      },
      '/api/v1/profiles': {
        get: {
          tags: ['Profiles'],
          security: bearerAuth,
          summary: 'Get authenticated user full profile and visibility settings',
          responses: stdResponses('200', 'Returns full own profile'),
        },
        patch: {
          tags: ['Profiles'],
          security: bearerAuth,
          summary: 'Update profile fields, musical preferences, and PUBLIC / FRIENDS / PRIVATE visibilities',
          requestBody: jsonBody({
            type: 'object',
            properties: {
              username: { type: 'string' },
              city: { type: 'string', nullable: true },
              country: { type: 'string', nullable: true },
              age: { type: 'integer', nullable: true },
              musicalPreferences: { type: 'array', items: { type: 'string' } },
              usernameVisibility: { type: 'string', enum: ['PUBLIC', 'FRIENDS', 'PRIVATE'] },
              emailVisibility: { type: 'string', enum: ['PUBLIC', 'FRIENDS', 'PRIVATE'] },
              cityVisibility: { type: 'string', enum: ['PUBLIC', 'FRIENDS', 'PRIVATE'] },
              countryVisibility: { type: 'string', enum: ['PUBLIC', 'FRIENDS', 'PRIVATE'] },
              ageVisibility: { type: 'string', enum: ['PUBLIC', 'FRIENDS', 'PRIVATE'] },
              musicalPreferencesVisibility: { type: 'string', enum: ['PUBLIC', 'FRIENDS', 'PRIVATE'] },
            },
          }),
          responses: stdResponses('200', 'Returns updated profile'),
        },
      },
      '/api/v1/profiles/{userId}': {
        get: {
          tags: ['Profiles'],
          security: bearerAuth,
          summary: 'Get another user profile filtered by caller relationship (Self / Friend / Stranger)',
          parameters: [uuidParam('userId', 'Target User UUID')],
          responses: stdResponses('200', 'Returns privacy-filtered profile'),
        },
      },
      '/api/v1/friends': {
        get: {
          tags: ['Friends'],
          security: bearerAuth,
          summary: 'List accepted friends, incoming requests, and outgoing requests',
          responses: stdResponses('200', 'Returns friends, incomingRequests, outgoingRequests'),
        },
      },
      '/api/v1/friends/users': {
        get: {
          tags: ['Friends'],
          security: bearerAuth,
          summary: 'Search users by username and get friendship relationship status',
          parameters: [
            { name: 'query', in: 'query', required: false, schema: { type: 'string' } },
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 50 } },
          ],
          responses: stdResponses('200', 'Returns matching users with relationship status'),
        },
      },
      '/api/v1/friends/requests': {
        post: {
          tags: ['Friends'],
          security: bearerAuth,
          summary: 'Send a friend request to another user',
          requestBody: jsonBody({
            type: 'object',
            required: ['targetUserId'],
            properties: { targetUserId: { type: 'string', format: 'uuid' } },
          }),
          responses: stdResponses('201', 'Friend request created'),
        },
      },
      '/api/v1/friends/requests/{userId}/accept': {
        post: {
          tags: ['Friends'],
          security: bearerAuth,
          summary: 'Accept an incoming friend request from :userId',
          parameters: [uuidParam('userId', 'Requester User UUID')],
          responses: stdResponses('200', 'Friendship accepted'),
        },
      },
      '/api/v1/friends/requests/{userId}': {
        delete: {
          tags: ['Friends'],
          security: bearerAuth,
          summary: 'Cancel an outgoing request or reject an incoming request with :userId',
          parameters: [uuidParam('userId', 'Other User UUID')],
          responses: stdResponses('200', 'Pending friend request deleted'),
        },
      },
      '/api/v1/friends/{userId}': {
        delete: {
          tags: ['Friends'],
          security: bearerAuth,
          summary: 'Remove an accepted friend (:userId)',
          parameters: [uuidParam('userId', 'Friend User UUID')],
          responses: stdResponses('200', 'Friend removed'),
        },
      },
      '/api/v1/playlists': {
        post: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Create a collaborative playlist',
          requestBody: jsonBody({
            type: 'object',
            required: ['title'],
            properties: {
              title: { type: 'string', maxLength: 120 },
              description: { type: 'string', maxLength: 500 },
              visibility: { type: 'string', enum: ['PUBLIC', 'PRIVATE'], default: 'PUBLIC' },
              editLicense: { type: 'string', enum: ['OPEN', 'INVITED_ONLY'], default: 'OPEN' },
            },
          }),
          responses: stdResponses('201', 'Playlist created with version 0'),
        },
        get: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'List all playlists accessible to the authenticated user',
          parameters: [
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100 } },
          ],
          responses: stdResponses('200', 'Returns accessible playlists'),
        },
      },
      '/api/v1/playlists/{playlistId}': {
        get: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Get playlist metadata and ordered tracks',
          parameters: [uuidParam('playlistId', 'Playlist UUID')],
          responses: stdResponses('200', 'Returns playlist and ordered tracks'),
        },
        patch: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Update playlist metadata, visibility, or editLicense (owner only)',
          parameters: [uuidParam('playlistId', 'Playlist UUID')],
          requestBody: jsonBody({
            type: 'object',
            properties: {
              title: { type: 'string', maxLength: 120 },
              description: { type: 'string', maxLength: 500 },
              visibility: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
              editLicense: { type: 'string', enum: ['OPEN', 'INVITED_ONLY'] },
            },
          }),
          responses: stdResponses('200', 'Playlist updated and `playlist:updated` broadcast'),
        },
        delete: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Delete playlist (owner only)',
          parameters: [uuidParam('playlistId', 'Playlist UUID')],
          responses: stdResponses('200', 'Playlist deleted and `playlist:deleted` broadcast'),
        },
      },
      '/api/v1/playlists/{playlistId}/invitations': {
        post: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Invite a collaborator to the playlist (owner only)',
          parameters: [uuidParam('playlistId', 'Playlist UUID')],
          requestBody: jsonBody({
            type: 'object',
            required: ['inviteeId'],
            properties: { inviteeId: { type: 'string', format: 'uuid' } },
          }),
          responses: stdResponses('201', 'User invited and `playlist:invited` broadcast'),
        },
      },
      '/api/v1/playlists/{playlistId}/invitations/{inviteeId}': {
        delete: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Revoke a collaborator invitation (owner only)',
          parameters: [
            uuidParam('playlistId', 'Playlist UUID'),
            uuidParam('inviteeId', 'Invited User UUID'),
          ],
          responses: stdResponses('200', 'Invitation revoked and unauthorized sockets evicted'),
        },
      },
      '/api/v1/playlists/{playlistId}/tracks': {
        get: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'List ordered tracks and current playlist version',
          parameters: [uuidParam('playlistId', 'Playlist UUID')],
          responses: stdResponses('200', 'Returns tracks and version'),
        },
        post: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Append a track to the playlist and increment version',
          parameters: [uuidParam('playlistId', 'Playlist UUID')],
          requestBody: jsonBody({
            type: 'object',
            required: ['title'],
            properties: {
              title: { type: 'string', maxLength: 200 },
              artist: { type: 'string', maxLength: 200 },
              durationSeconds: { type: 'integer', minimum: 1, maximum: 86400 },
              sourceUrl: { type: 'string', format: 'uri' },
              expectedVersion: { type: 'integer', minimum: 0 },
            },
          }),
          responses: stdResponses('201', 'Track appended and `playlist:updated` broadcast'),
        },
      },
      '/api/v1/playlists/{playlistId}/tracks/{trackId}/position': {
        patch: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Move a track to targetPosition with optimistic/pessimistic version check',
          parameters: [
            uuidParam('playlistId', 'Playlist UUID'),
            uuidParam('trackId', 'PlaylistTrack UUID'),
          ],
          requestBody: jsonBody({
            type: 'object',
            required: ['targetPosition', 'expectedVersion'],
            properties: {
              targetPosition: { type: 'integer', minimum: 0 },
              expectedVersion: { type: 'integer', minimum: 0 },
            },
          }),
          responses: stdResponses('200', 'Track moved and `playlist:updated` broadcast'),
        },
      },
      '/api/v1/playlists/{playlistId}/tracks/{trackId}': {
        delete: {
          tags: ['Playlists'],
          security: bearerAuth,
          summary: 'Remove a track from the playlist and compact positions',
          parameters: [
            uuidParam('playlistId', 'Playlist UUID'),
            uuidParam('trackId', 'PlaylistTrack UUID'),
            { name: 'expectedVersion', in: 'query', required: false, schema: { type: 'integer', minimum: 0 } },
          ],
          responses: stdResponses('200', 'Track removed and `playlist:updated` broadcast'),
        },
      },
      '/api/v1/music-events': {
        post: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Create a Music Track Vote room',
          requestBody: jsonBody({
            type: 'object',
            required: ['title'],
            properties: {
              title: { type: 'string', maxLength: 120 },
              description: { type: 'string', maxLength: 500 },
              visibility: { type: 'string', enum: ['PUBLIC', 'PRIVATE'], default: 'PUBLIC' },
              votingLicense: { type: 'string', enum: ['OPEN', 'INVITED_ONLY', 'GEO_TEMPORAL'], default: 'OPEN' },
              latitude: { type: 'number', minimum: -90, maximum: 90 },
              longitude: { type: 'number', minimum: -180, maximum: 180 },
              radiusKm: { type: 'number', minimum: 0.01, maximum: 500 },
              votingStartsAt: { type: 'string', format: 'date-time' },
              votingEndsAt: { type: 'string', format: 'date-time' },
            },
          }),
          responses: stdResponses('201', 'Voting room created'),
        },
        get: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'List accessible voting rooms',
          parameters: [
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100 } },
          ],
          responses: stdResponses('200', 'Returns accessible voting rooms'),
        },
      },
      '/api/v1/music-events/{eventId}': {
        get: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Get voting room metadata and settings',
          parameters: [uuidParam('eventId', 'MusicEvent UUID')],
          responses: stdResponses('200', 'Returns voting room'),
        },
        patch: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Update voting room status, visibility, or voting license (owner only)',
          parameters: [uuidParam('eventId', 'MusicEvent UUID')],
          requestBody: jsonBody({
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              visibility: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
              status: { type: 'string', enum: ['OPEN', 'CLOSED'] },
              votingLicense: { type: 'string', enum: ['OPEN', 'INVITED_ONLY', 'GEO_TEMPORAL'] },
              latitude: { type: 'number' },
              longitude: { type: 'number' },
              radiusKm: { type: 'number' },
              votingStartsAt: { type: 'string', format: 'date-time' },
              votingEndsAt: { type: 'string', format: 'date-time' },
            },
          }),
          responses: stdResponses('200', 'Voting room updated'),
        },
        delete: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Delete voting room (owner only)',
          parameters: [uuidParam('eventId', 'MusicEvent UUID')],
          responses: stdResponses('200', 'Voting room deleted'),
        },
      },
      '/api/v1/music-events/{eventId}/invitations': {
        post: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Invite a user to a voting room (owner only)',
          parameters: [uuidParam('eventId', 'MusicEvent UUID')],
          requestBody: jsonBody({
            type: 'object',
            required: ['inviteeId'],
            properties: { inviteeId: { type: 'string', format: 'uuid' } },
          }),
          responses: stdResponses('201', 'User invited and `event:invited` broadcast'),
        },
      },
      '/api/v1/music-events/{eventId}/invitations/{inviteeId}': {
        delete: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Revoke a voting room invitation (owner only)',
          parameters: [
            uuidParam('eventId', 'MusicEvent UUID'),
            uuidParam('inviteeId', 'Invited User UUID'),
          ],
          responses: stdResponses('200', 'Invitation revoked'),
        },
      },
      '/api/v1/music-events/{eventId}/tracks': {
        post: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Suggest a track into the voting queue',
          parameters: [uuidParam('eventId', 'MusicEvent UUID')],
          requestBody: jsonBody({
            type: 'object',
            required: ['title'],
            properties: {
              title: { type: 'string', maxLength: 200 },
              artist: { type: 'string', maxLength: 200 },
              durationSeconds: { type: 'integer', minimum: 1, maximum: 86400 },
              sourceUrl: { type: 'string', format: 'uri' },
            },
          }),
          responses: stdResponses('201', 'Track suggested and `event:updated` broadcast'),
        },
        get: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'List queued tracks ordered by votes DESC, createdAt ASC, id ASC',
          parameters: [
            uuidParam('eventId', 'MusicEvent UUID'),
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100 } },
          ],
          responses: stdResponses('200', 'Returns ranked waiting queue'),
        },
      },
      '/api/v1/music-events/{eventId}/tracks/{trackId}': {
        delete: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Remove a queued track (owner only)',
          parameters: [
            uuidParam('eventId', 'MusicEvent UUID'),
            uuidParam('trackId', 'TrackSuggestion UUID'),
          ],
          responses: stdResponses('200', 'Queued track marked REMOVED'),
        },
      },
      '/api/v1/music-events/{eventId}/tracks/{trackId}/votes': {
        post: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Cast a vote for a queued track (supports GEO_TEMPORAL coordinates)',
          parameters: [
            uuidParam('eventId', 'MusicEvent UUID'),
            uuidParam('trackId', 'TrackSuggestion UUID'),
          ],
          requestBody: jsonBody(
            {
              type: 'object',
              properties: {
                latitude: { type: 'number', minimum: -90, maximum: 90 },
                longitude: { type: 'number', minimum: -180, maximum: 180 },
              },
            },
            false,
          ),
          responses: stdResponses('201', 'Vote recorded and `event:updated` broadcast'),
        },
        delete: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Withdraw caller vote from a queued track',
          parameters: [
            uuidParam('eventId', 'MusicEvent UUID'),
            uuidParam('trackId', 'TrackSuggestion UUID'),
          ],
          responses: stdResponses('200', 'Vote removed and `event:updated` broadcast'),
        },
      },
      '/api/v1/music-events/{eventId}/state': {
        get: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Get full room state (event settings, current PLAYING track, and ranked QUEUED tracks)',
          parameters: [uuidParam('eventId', 'MusicEvent UUID')],
          responses: stdResponses('200', 'Returns event, currentTrack, tracks, and refreshIntervalMs'),
        },
      },
      '/api/v1/music-events/{eventId}/playback/advance': {
        post: {
          tags: ['MusicEvents'],
          security: bearerAuth,
          summary: 'Advance playback to the highest-voted queued track (owner only)',
          parameters: [uuidParam('eventId', 'MusicEvent UUID')],
          requestBody: jsonBody({
            type: 'object',
            required: ['expectedPlaybackVersion'],
            properties: {
              expectedPlaybackVersion: { type: 'integer', minimum: 0 },
            },
          }),
          responses: stdResponses('201', 'Advances playing track, increments playbackVersion, and broadcasts `event:updated`'),
        },
      },
    },
    'x-realtime-socketio': {
      namespace: '/realtime',
      authentication: 'Pass JWT in handshake `auth: { token }` or `Authorization: Bearer <token>` header',
      commands: ['playlist:join', 'playlist:leave', 'event:join', 'event:leave'],
      events: [
        'playlist:updated',
        'playlist:deleted',
        'playlist:invited',
        'event:updated',
        'event:deleted',
        'event:invited',
        'access:revoked',
        'auth:expired',
      ],
    },
  };
}
