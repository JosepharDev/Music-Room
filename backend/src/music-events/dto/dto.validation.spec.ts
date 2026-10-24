import 'reflect-metadata';
import { validate } from 'class-validator';

import { CreateEventInvitationDto } from './create-event-invitation.dto.js';
import { CreateMusicEventDto } from './create-music-event.dto.js';
import { CreateTrackSuggestionDto } from './create-track-suggestion.dto.js';
import { ListMusicEventsQueryDto } from './list-music-events-query.dto.js';
import { UpdateMusicEventDto } from './update-music-event.dto.js';
import { AdvancePlaybackDto } from './advance-playback.dto.js';
import { VoteLocationDto } from './vote-location.dto.js';

describe('Music event DTO validation', () => {
  it.each(['2026-02-31T16:00:00Z', '2026-01-01T16:00:00', '2026-01-01'])(
    'rejects invalid or timezone-free voting timestamps %s',
    async (votingStartsAt) => {
      expect(
        await validate(
          Object.assign(new UpdateMusicEventDto(), { votingStartsAt }),
        ),
      ).not.toHaveLength(0);
    },
  );
  it.each([
    'votingLicense',
    'latitude',
    'longitude',
    'radiusKm',
    'votingStartsAt',
    'votingEndsAt',
    'visibility',
    'title',
    'status',
  ])('rejects explicit null for update field %s', async (key) => {
    expect(
      await validate(Object.assign(new UpdateMusicEventDto(), { [key]: null })),
    ).not.toHaveLength(0);
  });

  it.each([-1, 0.5, null, '0'])(
    'rejects invalid playback version %j',
    async (expectedPlaybackVersion) => {
      expect(
        await validate(
          Object.assign(new AdvancePlaybackDto(), { expectedPlaybackVersion }),
        ),
      ).not.toHaveLength(0);
    },
  );

  it('rejects null location and non-HTTPS playback sources', async () => {
    expect(
      await validate(Object.assign(new VoteLocationDto(), { latitude: null })),
    ).not.toHaveLength(0);
    expect(
      await validate(
        Object.assign(new CreateTrackSuggestionDto(), {
          title: 'Track',
          sourceUrl: 'http://example.com/audio.mp3',
        }),
      ),
    ).not.toHaveLength(0);
  });
  it('requires UUID v4 invitees', async () => {
    const dto = Object.assign(new CreateEventInvitationDto(), {
      inviteeId: 'not-a-uuid',
    });
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('accepts valid event visibility values', async () => {
    const dto = Object.assign(new CreateMusicEventDto(), {
      title: 'Room',
      visibility: 'PRIVATE',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('requires positive integer track duration', async () => {
    const dto = Object.assign(new CreateTrackSuggestionDto(), {
      title: 'Track',
      durationSeconds: 0,
    });
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('rejects null optional text fields', async () => {
    const eventDto = Object.assign(new CreateMusicEventDto(), {
      title: 'Room',
      description: null,
    });
    const trackDto = Object.assign(new CreateTrackSuggestionDto(), {
      title: 'Track',
      artist: null,
    });

    expect(await validate(eventDto)).not.toHaveLength(0);
    expect(await validate(trackDto)).not.toHaveLength(0);
  });

  it('accepts omitted optional text fields', async () => {
    expect(
      await validate(
        Object.assign(new CreateMusicEventDto(), {
          title: 'Room',
        }),
      ),
    ).toHaveLength(0);
    expect(
      await validate(
        Object.assign(new CreateTrackSuggestionDto(), {
          title: 'Track',
        }),
      ),
    ).toHaveLength(0);
  });

  it('rejects list limits above the server maximum', async () => {
    const dto = Object.assign(new ListMusicEventsQueryDto(), { limit: 101 });
    expect(await validate(dto)).not.toHaveLength(0);
  });
});
