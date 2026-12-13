import React from 'react';
import { Headphones } from 'lucide-react';
import { huddleRoomId, type HuddleScope } from '@boardly/shared-types';
import { useHuddleStore } from '../../store/huddleStore';

interface HuddleTriggerButtonProps {
  scope: HuddleScope;
  targetId: string;
  title: string;
  compact?: boolean;
}

export const HuddleTriggerButton: React.FC<HuddleTriggerButtonProps> = ({
  scope,
  targetId,
  title,
  compact = false,
}) => {
  const roomId = huddleRoomId(scope, targetId);
  const currentTarget = useHuddleStore((s) => s.target);
  const orgRoom = useHuddleStore((s) => s.activeOrgRooms[roomId]);
  const startOrJoinHuddle = useHuddleStore((s) => s.startOrJoinHuddle);

  const isInThisHuddle =
    currentTarget && huddleRoomId(currentTarget.scope, currentTarget.targetId) === roomId;
  const count = orgRoom?.participants.length ?? 0;

  return (
    <button
      type="button"
      onClick={() => startOrJoinHuddle({ scope, targetId, title })}
      data-testid={`huddle-trigger-${scope}`}
      aria-label={isInThisHuddle ? `Active huddle: ${title}` : `Start or join ${title}`}
      title={
        isInThisHuddle
          ? 'Open huddle overlay'
          : count > 0
            ? `Join live huddle (${count})`
            : 'Start huddle'
      }
      className={`inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer shrink-0 ${
        compact ? 'px-2 py-1.5' : 'px-2.5 py-1.5'
      } ${
        isInThisHuddle
          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
          : count > 0
            ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15'
            : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/70'
      }`}
    >
      <Headphones className="w-3.5 h-3.5 shrink-0" />
      {!compact && (
        <span>{isInThisHuddle ? 'In Huddle' : count > 0 ? 'Join Huddle' : 'Huddle'}</span>
      )}
      {count > 0 && (
        <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[10px] font-bold">
          {count}
        </span>
      )}
    </button>
  );
};
