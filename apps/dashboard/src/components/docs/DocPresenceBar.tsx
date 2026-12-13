import React from 'react';
import { Lock, Wifi, WifiOff, Loader2, CheckCircle2 } from 'lucide-react';
import type { DocCollaborator, DocSyncStatus } from '@boardly/shared-types';

interface DocPresenceBarProps {
  collaborators: DocCollaborator[];
  status: DocSyncStatus;
  currentUserId?: string;
}

const STATUS_META: Record<
  DocSyncStatus,
  { label: string; className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  connecting: {
    label: 'Connecting…',
    className: 'bg-muted text-muted-foreground border-border',
    Icon: Loader2,
  },
  synced: {
    label: 'Live · Saved',
    className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
    Icon: CheckCircle2,
  },
  syncing: {
    label: 'Syncing…',
    className: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25',
    Icon: Wifi,
  },
  offline: {
    label: 'Reconnecting…',
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
    Icon: WifiOff,
  },
  readonly: {
    label: 'Read-only',
    className: 'bg-muted text-muted-foreground border-border',
    Icon: Lock,
  },
};

export const DocPresenceBar: React.FC<DocPresenceBarProps> = ({
  collaborators,
  status,
  currentUserId,
}) => {
  const { label, className, Icon } = STATUS_META[status];
  const visible = collaborators.slice(0, 5);
  const extra = collaborators.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      {visible.length > 0 && (
        <div
          className="flex -space-x-1.5 items-center py-0.5"
          aria-label="Active document collaborators"
        >
          {visible.map((c) => {
            const initials = (c.name || 'U')
              .split(' ')
              .map((p) => p[0])
              .join('')
              .toUpperCase()
              .slice(0, 2);
            const isSelf = currentUserId && c.userId === currentUserId;
            return (
              <div
                key={c.clientId}
                title={`${c.name}${isSelf ? ' (You)' : ''}${c.isTyping ? ' — typing…' : ' — viewing'}`}
                className={`relative w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold bg-background border-2 transition-transform hover:scale-110 ${
                  c.isTyping ? 'animate-pulse' : ''
                }`}
                style={{ borderColor: c.color, color: c.color }}
              >
                {c.avatarUrl ? (
                  <img
                    src={c.avatarUrl}
                    alt={c.name}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
                {c.isTyping && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-background"
                    style={{ backgroundColor: c.color }}
                  />
                )}
              </div>
            );
          })}
          {extra > 0 && (
            <div className="w-7 h-7 rounded-full bg-muted border border-border text-muted-foreground flex items-center justify-center text-[10px] font-semibold">
              +{extra}
            </div>
          )}
        </div>
      )}

      <span
        data-testid="doc-sync-status"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${className}`}
      >
        <Icon className={`w-3 h-3 ${status === 'connecting' ? 'animate-spin' : ''}`} />
        <span>{label}</span>
      </span>
    </div>
  );
};
