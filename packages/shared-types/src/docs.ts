export type DocSyncStatus = 'connecting' | 'synced' | 'syncing' | 'offline' | 'readonly';

export type DocEmbedKind = 'card' | 'board' | 'diagram' | 'code_runner';

export interface DocCollaborator {
  clientId: number;
  userId: string;
  name: string;
  email?: string;
  avatarUrl?: string | null;
  color: string;
  isTyping?: boolean;
  lastActiveAt: number;
}

export const DOC_MAX_UPDATE_BYTES = 512 * 1024;

/** High-contrast palette for inline collaboration carets and presence rings. */
export const DOC_CURSOR_PALETTE = [
  '#0ea5e9',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#6366f1',
] as const;

export function colorForUserId(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  return DOC_CURSOR_PALETTE[Math.abs(hash) % DOC_CURSOR_PALETTE.length]!;
}
