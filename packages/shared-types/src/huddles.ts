export type HuddleScope = 'channel' | 'project' | 'office';

export type HuddleSignalKind = 'offer' | 'answer' | 'ice';

export interface HuddleParticipant {
  userId: string;
  name: string;
  email?: string;
  avatarUrl?: string | null;
  isMuted: boolean;
  isVideoOn: boolean;
  isScreenSharing: boolean;
  joinedAt: number;
}

export interface HuddleRoomState {
  roomId: string;
  scope: HuddleScope;
  targetId: string;
  title: string;
  organizationId: string;
  participants: HuddleParticipant[];
  startedAt: number;
}

export function huddleRoomId(scope: HuddleScope, targetId: string): string {
  return `${scope}:${targetId}`;
}

export function officeHuddleTargetId(organizationId: string, zoneId: string): string {
  return `${organizationId}:${zoneId}`;
}
