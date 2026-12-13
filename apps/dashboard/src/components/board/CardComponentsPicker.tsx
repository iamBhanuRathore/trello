import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Check, Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { componentsService } from '../../lib/componentsService';
import { getApiErrorMessage } from '../../lib/api';
import { QueryError } from '../common/QueryError';

interface CardComponentsPickerProps {
  boardId?: string;
  cardId: string;
}

export const CardComponentsPicker: React.FC<CardComponentsPickerProps> = ({ boardId, cardId }) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const {
    data: cardComponents = [],
    isError: cardCompError,
    refetch: refetchCardComp,
  } = useQuery({
    queryKey: ['cardComponents', cardId],
    queryFn: () => componentsService.listCardComponents(cardId),
    enabled: !!cardId,
  });

  const {
    data: boardComponents = [],
    isError: boardCompError,
    refetch: refetchBoardComp,
  } = useQuery({
    queryKey: ['boardComponents', boardId],
    queryFn: () => componentsService.listBoardComponents(boardId!),
    enabled: !!boardId && open,
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ componentId, attached }: { componentId: string; attached: boolean }) => {
      if (attached) {
        await componentsService.detachCardComponent(cardId, componentId);
      } else {
        await componentsService.attachCardComponent(cardId, componentId);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cardComponents', cardId] });
      void queryClient.invalidateQueries({ queryKey: ['card', cardId] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update card component')),
  });

  const attachedIds = new Set(cardComponents.map((c) => c.id));

  return (
    <div className="relative text-sm flex items-start gap-2 pt-2 border-t border-border/50">
      <div className="w-24 text-muted-foreground font-medium flex items-center gap-1.5 shrink-0 pt-1">
        <Boxes className="w-3.5 h-3.5" />
        <span>Components:</span>
      </div>
      <div className="flex-1 min-w-0">
        {cardCompError ? (
          <QueryError
            compact
            message="Couldn't load components."
            onRetry={() => void refetchCardComp()}
          />
        ) : (
          <div className="flex items-center gap-1.5 flex-wrap">
            {cardComponents.length > 0 ? (
              cardComponents.map((comp) => (
                <span
                  key={comp.id}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-primary/10 text-primary border border-primary/25"
                >
                  <span>{comp.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove component ${comp.name}`}
                    className="hover:opacity-100 opacity-70 ml-0.5 cursor-pointer"
                    onClick={() => toggleMutation.mutate({ componentId: comp.id, attached: true })}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            ) : (
              <span className="text-muted-foreground italic text-xs">No components</span>
            )}
            {boardId && (
              <button
                type="button"
                className="text-xs text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer ml-1"
                onClick={() => setOpen((prev) => !prev)}
              >
                <Plus className="w-3.5 h-3.5" /> Add component
              </button>
            )}
          </div>
        )}

        {open && boardId && (
          <div
            ref={popoverRef}
            className="mt-1.5 w-72 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg p-2.5 space-y-2 z-50"
          >
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Board Components</span>
              <Link
                to="/admin/components"
                className="text-[11px] text-primary hover:underline"
                onClick={() => setOpen(false)}
              >
                Manage
              </Link>
            </div>
            {boardCompError ? (
              <QueryError
                compact
                message="Couldn't load board components."
                onRetry={() => void refetchBoardComp()}
              />
            ) : boardComponents.length === 0 ? (
              <p className="text-xs text-muted-foreground py-1">No components on this board yet.</p>
            ) : (
              <div className="max-h-44 overflow-y-auto space-y-1">
                {boardComponents.map((comp) => {
                  const attached = attachedIds.has(comp.id);
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      disabled={toggleMutation.isPending}
                      onClick={() => toggleMutation.mutate({ componentId: comp.id, attached })}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-xs hover:bg-muted/70 cursor-pointer"
                    >
                      <span className="truncate font-medium">{comp.name}</span>
                      {attached && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
