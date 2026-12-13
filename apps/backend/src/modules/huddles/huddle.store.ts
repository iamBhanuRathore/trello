import {
  huddleRoomId,
  type HuddleParticipant,
  type HuddleRoomState,
  type HuddleScope,
} from '@boardly/shared-types';

interface InternalRoom {
  roomId: string;
  scope: HuddleScope;
  targetId: string;
  title: string;
  organizationId: string;
  startedAt: number;
  participants: Map<string, HuddleParticipant>;
  socketsByUser: Map<string, Set<object>>;
}

/**
 * In-memory registry of active WebRTC huddle rooms and per-user socket handles.
 * Keeps disconnect cleanup O(rooms-for-socket) and broadcasts authoritative room
 * snapshots whenever participants join, leave, or toggle mic/camera/screen.
 */
function socketKey(socket: object): object {
  const maybe = socket as { data?: object };
  return maybe?.data && typeof maybe.data === 'object' ? maybe.data : socket;
}

class HuddleRoomRegistry {
  private rooms = new Map<string, InternalRoom>();
  private socketRooms = new WeakMap<object, Set<string>>();

  joinRoom(params: {
    scope: HuddleScope;
    targetId: string;
    organizationId: string;
    title: string;
    participant: HuddleParticipant;
    socket: object;
  }): HuddleRoomState {
    const roomId = huddleRoomId(params.scope, params.targetId);
    let room = this.rooms.get(roomId);
    if (!room) {
      room = {
        roomId,
        scope: params.scope,
        targetId: params.targetId,
        title: params.title,
        organizationId: params.organizationId,
        startedAt: Date.now(),
        participants: new Map(),
        socketsByUser: new Map(),
      };
      this.rooms.set(roomId, room);
    } else if (params.title && room.title !== params.title) {
      room.title = params.title;
    }

    const existing = room.participants.get(params.participant.userId);
    room.participants.set(params.participant.userId, {
      ...params.participant,
      joinedAt: existing?.joinedAt ?? params.participant.joinedAt,
    });

    const conn = socketKey(params.socket);
    let userSockets = room.socketsByUser.get(params.participant.userId);
    if (!userSockets) {
      userSockets = new Set();
      room.socketsByUser.set(params.participant.userId, userSockets);
    }
    userSockets.add(conn);

    let joinedSet = this.socketRooms.get(conn);
    if (!joinedSet) {
      joinedSet = new Set();
      this.socketRooms.set(conn, joinedSet);
    }
    joinedSet.add(roomId);

    return this.toState(room);
  }

  leaveRoom(
    roomId: string,
    userId: string,
    socket: object
  ): {
    room: HuddleRoomState | null;
    organizationId: string | null;
    scope: HuddleScope | null;
    targetId: string | null;
  } {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { room: null, organizationId: null, scope: null, targetId: null };
    }

    const conn = socketKey(socket);
    const userSockets = room.socketsByUser.get(userId);
    userSockets?.delete(conn);
    this.socketRooms.get(conn)?.delete(roomId);

    if (!userSockets || userSockets.size === 0) {
      room.socketsByUser.delete(userId);
      room.participants.delete(userId);
    }

    if (room.participants.size === 0) {
      this.rooms.delete(roomId);
      return {
        room: {
          roomId: room.roomId,
          scope: room.scope,
          targetId: room.targetId,
          title: room.title,
          organizationId: room.organizationId,
          startedAt: room.startedAt,
          participants: [],
        },
        organizationId: room.organizationId,
        scope: room.scope,
        targetId: room.targetId,
      };
    }

    return {
      room: this.toState(room),
      organizationId: room.organizationId,
      scope: room.scope,
      targetId: room.targetId,
    };
  }

  leaveAllForSocket(
    socket: object,
    userId: string
  ): Array<{
    room: HuddleRoomState;
    organizationId: string;
    scope: HuddleScope;
    targetId: string;
  }> {
    const conn = socketKey(socket);
    const joined = this.socketRooms.get(conn);
    if (!joined || joined.size === 0) return [];

    const results: Array<{
      room: HuddleRoomState;
      organizationId: string;
      scope: HuddleScope;
      targetId: string;
    }> = [];
    for (const roomId of [...joined]) {
      const res = this.leaveRoom(roomId, userId, conn);
      if (res.room && res.organizationId && res.scope && res.targetId) {
        results.push({
          room: res.room,
          organizationId: res.organizationId,
          scope: res.scope,
          targetId: res.targetId,
        });
      }
    }
    this.socketRooms.delete(conn);
    return results;
  }

  updateMediaState(
    roomId: string,
    userId: string,
    patch: Partial<Pick<HuddleParticipant, 'isMuted' | 'isVideoOn' | 'isScreenSharing'>>
  ): HuddleRoomState | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const current = room.participants.get(userId);
    if (!current) return null;

    room.participants.set(userId, {
      ...current,
      isMuted: patch.isMuted ?? current.isMuted,
      isVideoOn: patch.isVideoOn ?? current.isVideoOn,
      isScreenSharing: patch.isScreenSharing ?? current.isScreenSharing,
    });
    return this.toState(room);
  }

  hasParticipant(roomId: string, userId: string): boolean {
    return this.rooms.get(roomId)?.participants.has(userId) ?? false;
  }

  getRoom(roomId: string): HuddleRoomState | null {
    const room = this.rooms.get(roomId);
    return room ? this.toState(room) : null;
  }

  listOrgActiveRooms(organizationId: string): HuddleRoomState[] {
    const out: HuddleRoomState[] = [];
    for (const room of this.rooms.values()) {
      if (room.organizationId === organizationId && room.participants.size > 0) {
        out.push(this.toState(room));
      }
    }
    return out;
  }

  resetForTests(): void {
    this.rooms.clear();
  }

  private toState(room: InternalRoom): HuddleRoomState {
    return {
      roomId: room.roomId,
      scope: room.scope,
      targetId: room.targetId,
      title: room.title,
      organizationId: room.organizationId,
      startedAt: room.startedAt,
      participants: [...room.participants.values()].sort((a, b) => a.joinedAt - b.joinedAt),
    };
  }
}

export const huddleStore = new HuddleRoomRegistry();
