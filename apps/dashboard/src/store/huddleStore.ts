import { create } from 'zustand';
import { huddleRoomId, type HuddleRoomState, type HuddleScope } from '@boardly/shared-types';

export interface HuddleTarget {
  scope: HuddleScope;
  targetId: string;
  title: string;
}

export type HuddleConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

interface HuddleStoreState {
  target: HuddleTarget | null;
  room: HuddleRoomState | null;
  activeOrgRooms: Record<string, HuddleRoomState>;
  isMuted: boolean;
  isVideoOn: boolean;
  isScreenSharing: boolean;
  isMinimized: boolean;
  connectionStatus: HuddleConnectionStatus;
  mediaNotice: string | null;

  startOrJoinHuddle: (target: HuddleTarget) => void;
  leaveHuddle: () => void;
  toggleMinimized: () => void;
  setMinimized: (minimized: boolean) => void;
  setRoom: (room: HuddleRoomState | null) => void;
  setOrgRooms: (rooms: HuddleRoomState[]) => void;
  upsertOrgRoom: (room: HuddleRoomState) => void;
  setMediaFlags: (
    patch: Partial<{ isMuted: boolean; isVideoOn: boolean; isScreenSharing: boolean }>
  ) => void;
  setConnectionStatus: (status: HuddleConnectionStatus) => void;
  setMediaNotice: (notice: string | null) => void;
}

export const useHuddleStore = create<HuddleStoreState>((set) => ({
  target: null,
  room: null,
  activeOrgRooms: {},
  isMuted: true,
  isVideoOn: false,
  isScreenSharing: false,
  isMinimized: false,
  connectionStatus: 'idle',
  mediaNotice: null,

  startOrJoinHuddle: (target) =>
    set((state) => {
      const nextId = huddleRoomId(target.scope, target.targetId);
      const currentId = state.target
        ? huddleRoomId(state.target.scope, state.target.targetId)
        : null;
      if (currentId === nextId) {
        return { isMinimized: false };
      }
      return {
        target,
        room: null,
        isMuted: true,
        isVideoOn: false,
        isScreenSharing: false,
        isMinimized: false,
        connectionStatus: 'connecting',
        mediaNotice: null,
      };
    }),

  leaveHuddle: () =>
    set({
      target: null,
      room: null,
      isMuted: true,
      isVideoOn: false,
      isScreenSharing: false,
      isMinimized: false,
      connectionStatus: 'idle',
      mediaNotice: null,
    }),

  toggleMinimized: () => set((s) => ({ isMinimized: !s.isMinimized })),
  setMinimized: (isMinimized) => set({ isMinimized }),
  setRoom: (room) => set({ room }),

  setOrgRooms: (rooms) =>
    set(() => {
      const map: Record<string, HuddleRoomState> = {};
      for (const r of rooms) {
        if (r.participants.length > 0) map[r.roomId] = r;
      }
      return { activeOrgRooms: map };
    }),

  upsertOrgRoom: (room) =>
    set((state) => {
      const next = { ...state.activeOrgRooms };
      if (room.participants.length === 0) {
        delete next[room.roomId];
      } else {
        next[room.roomId] = room;
      }
      return { activeOrgRooms: next };
    }),

  setMediaFlags: (patch) => set((s) => ({ ...s, ...patch })),
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setMediaNotice: (mediaNotice) => set({ mediaNotice }),
}));
