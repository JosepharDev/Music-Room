import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  PlaylistEditLicense,
  PlaylistVisibility,
} from '../../generated/prisma/client.js';
import { AddPlaylistTrackDto } from './add-playlist-track.dto.js';
import { CreatePlaylistInvitationDto } from './create-playlist-invitation.dto.js';
import { CreatePlaylistDto } from './create-playlist.dto.js';
import { ListPlaylistsQueryDto } from './list-playlists-query.dto.js';
import { MovePlaylistTrackDto } from './move-playlist-track.dto.js';
import { RemovePlaylistTrackDto } from './remove-playlist-track.dto.js';
import { UpdatePlaylistDto } from './update-playlist.dto.js';

describe('Playlists DTO validation', () => {
  it('validates CreatePlaylistDto and trims title/description', async () => {
    const valid = plainToInstance(CreatePlaylistDto, {
      title: '  Late Night Vibes  ',
      description: '  Chill beats  ',
      visibility: PlaylistVisibility.PRIVATE,
      editLicense: PlaylistEditLicense.INVITED_ONLY,
    });
    expect(await validate(valid)).toHaveLength(0);
    expect(valid.title).toBe('Late Night Vibes');
    expect(valid.description).toBe('Chill beats');

    const emptyTitle = plainToInstance(CreatePlaylistDto, { title: '   ' });
    expect(await validate(emptyTitle)).not.toHaveLength(0);
  });

  it('rejects null fields in UpdatePlaylistDto and accepts partial updates', async () => {
    const nullTitle = plainToInstance(UpdatePlaylistDto, { title: null });
    expect(await validate(nullTitle)).not.toHaveLength(0);

    const validPartial = plainToInstance(UpdatePlaylistDto, {
      editLicense: PlaylistEditLicense.INVITED_ONLY,
    });
    expect(await validate(validPartial)).toHaveLength(0);
  });

  it('requires a UUID v4 for CreatePlaylistInvitationDto', async () => {
    const invalid = plainToInstance(CreatePlaylistInvitationDto, {
      inviteeId: 'not-a-uuid',
    });
    expect(await validate(invalid)).not.toHaveLength(0);

    const valid = plainToInstance(CreatePlaylistInvitationDto, {
      inviteeId: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(await validate(valid)).toHaveLength(0);
  });

  it('validates AddPlaylistTrackDto fields and HTTPS sourceUrl', async () => {
    const valid = plainToInstance(AddPlaylistTrackDto, {
      title: '  Get Lucky  ',
      artist: '  Daft Punk  ',
      durationSeconds: 248,
      sourceUrl: 'https://cdn.example.com/tracks/get-lucky.mp3',
      expectedVersion: 0,
    });
    expect(await validate(valid)).toHaveLength(0);
    expect(valid.title).toBe('Get Lucky');
    expect(valid.artist).toBe('Daft Punk');

    const insecureUrl = plainToInstance(AddPlaylistTrackDto, {
      title: 'Get Lucky',
      sourceUrl: 'http://cdn.example.com/tracks/get-lucky.mp3',
    });
    expect(await validate(insecureUrl)).not.toHaveLength(0);
  });

  it('validates MovePlaylistTrackDto, RemovePlaylistTrackDto, and ListPlaylistsQueryDto', async () => {
    const validMove = plainToInstance(MovePlaylistTrackDto, {
      targetPosition: 0,
      expectedVersion: 2,
    });
    expect(await validate(validMove)).toHaveLength(0);

    const invalidMove = plainToInstance(MovePlaylistTrackDto, {
      targetPosition: -1,
      expectedVersion: 0,
    });
    expect(await validate(invalidMove)).not.toHaveLength(0);

    const validRemove = plainToInstance(RemovePlaylistTrackDto, {
      expectedVersion: '3',
    });
    expect(await validate(validRemove)).toHaveLength(0);
    expect(validRemove.expectedVersion).toBe(3);

    const validList = plainToInstance(ListPlaylistsQueryDto, { limit: '25' });
    expect(await validate(validList)).toHaveLength(0);
    expect(validList.limit).toBe(25);
  });
});
