import { Injectable, Logger } from '@nestjs/common';
import type { Namespace } from 'socket.io';

import {
  type AccessRevokedPayload,
  type EventChangeReason,
  type EventUpdatedPayload,
  type InvitedPayload,
  type PlaylistChangeReason,
  type PlaylistUpdatedPayload,
  type RealtimeResource,
  type ResourceDeletedPayload,
  RealtimeEvent,
  eventRoom,
  playlistRoom,
  resourceRoom,
  userRoom,
} from './realtime.events.js';

/**
 * Publishes invalidation events to connected clients.
 *
 * Callers must only publish after their database transaction has committed,
 * so a client that refetches on receipt always reads the new state.
 * Publishing never throws: a realtime failure must not fail the REST request
 * that already succeeded. Clients fall back to refetching on reconnect.
 */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private server: Namespace | null = null;

  bindServer(server: Namespace) {
    this.server = server;
  }

  playlistUpdated(input: {
    playlistId: string;
    version: number;
    reason: PlaylistChangeReason;
    actorId: string;
    trackId?: string;
  }) {
    const payload: PlaylistUpdatedPayload = { ...input, at: this.now() };
    this.emit(
      playlistRoom(input.playlistId),
      RealtimeEvent.PLAYLIST_UPDATED,
      payload,
    );
  }

  playlistDeleted(playlistId: string, actorId: string) {
    const payload: ResourceDeletedPayload = {
      id: playlistId,
      actorId,
      at: this.now(),
    };
    this.emit(playlistRoom(playlistId), RealtimeEvent.PLAYLIST_DELETED, payload);
    this.closeRoom(playlistRoom(playlistId));
  }

  playlistInvited(playlistId: string, inviteeId: string, invitedById: string) {
    const payload: InvitedPayload = {
      id: playlistId,
      invitedById,
      at: this.now(),
    };
    this.emit(userRoom(inviteeId), RealtimeEvent.PLAYLIST_INVITED, payload);
  }

  eventUpdated(input: {
    eventId: string;
    reason: EventChangeReason;
    actorId: string;
    trackId?: string;
    playbackVersion?: number;
  }) {
    const payload: EventUpdatedPayload = { ...input, at: this.now() };
    this.emit(eventRoom(input.eventId), RealtimeEvent.EVENT_UPDATED, payload);
  }

  eventDeleted(eventId: string, actorId: string) {
    const payload: ResourceDeletedPayload = {
      id: eventId,
      actorId,
      at: this.now(),
    };
    this.emit(eventRoom(eventId), RealtimeEvent.EVENT_DELETED, payload);
    this.closeRoom(eventRoom(eventId));
  }

  eventInvited(eventId: string, inviteeId: string, invitedById: string) {
    const payload: InvitedPayload = {
      id: eventId,
      invitedById,
      at: this.now(),
    };
    this.emit(userRoom(inviteeId), RealtimeEvent.EVENT_INVITED, payload);
  }

  /**
   * Removes sockets whose user lost access to a resource, e.g. after an
   * invitation is revoked or a resource becomes PRIVATE.
   *
   * @param allowedUserIds Users who may still view the resource, or `null`
   *   when the resource is PUBLIC and nobody has to be removed.
   */
  async restrictRoom(
    resource: RealtimeResource,
    id: string,
    allowedUserIds: ReadonlySet<string> | null,
  ) {
    if (!this.server || allowedUserIds === null) {
      return;
    }

    const room = resourceRoom(resource, id);
    try {
      const sockets = await this.server.in(room).fetchSockets();
      for (const socket of sockets) {
        const userId = (socket.data as { userId?: string }).userId;
        if (userId && allowedUserIds.has(userId)) {
          continue;
        }
        const payload: AccessRevokedPayload = { resource, id, at: this.now() };
        socket.emit(RealtimeEvent.ACCESS_REVOKED, payload);
        socket.leave(room);
      }
    } catch (error) {
      this.logger.warn(`Failed to restrict room ${room}: ${String(error)}`);
    }
  }

  private emit(room: string, event: string, payload: object) {
    if (!this.server) {
      return;
    }
    try {
      this.server.to(room).emit(event, payload);
    } catch (error) {
      this.logger.warn(`Failed to emit ${event} to ${room}: ${String(error)}`);
    }
  }

  private closeRoom(room: string) {
    if (!this.server) {
      return;
    }
    try {
      this.server.in(room).socketsLeave(room);
    } catch (error) {
      this.logger.warn(`Failed to close room ${room}: ${String(error)}`);
    }
  }

  private now() {
    return new Date().toISOString();
  }
}
