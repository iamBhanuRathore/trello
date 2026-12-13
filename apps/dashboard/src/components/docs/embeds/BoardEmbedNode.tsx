import React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ExternalLink, LayoutGrid, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { QueryError } from '../../common/QueryError';

interface TreeBoardOption {
  id: string;
  name: string;
  projectName: string;
}

const BoardEmbedView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const boardId = node.attrs.boardId as string | null;
  const canEdit = editor.isEditable;

  const {
    data: tree = [],
    isLoading: isTreeLoading,
    isError: isTreeError,
    refetch: refetchTree,
  } = useQuery({
    queryKey: ['workspaces', 'tree'],
    queryFn: async () => (await api.get('/workspaces/tree')).data,
    enabled: !boardId && canEdit,
  });

  const {
    data: boardFull,
    isLoading: isBoardLoading,
    isError: isBoardError,
    refetch: refetchBoard,
  } = useQuery({
    queryKey: ['board', 'full', boardId],
    queryFn: async () => (await api.get(`/boards/${boardId}/full`)).data,
    enabled: !!boardId,
  });

  const boardOptions: TreeBoardOption[] = React.useMemo(() => {
    const out: TreeBoardOption[] = [];
    for (const ws of Array.isArray(tree) ? tree : []) {
      for (const proj of ws.projects || []) {
        for (const b of proj.boards || []) {
          out.push({ id: b.id, name: b.name, projectName: proj.name });
        }
      }
    }
    return out;
  }, [tree]);

  return (
    <NodeViewWrapper
      className="my-3 rounded-xl border border-border bg-card/90 p-3.5 shadow-2xs not-prose"
      contentEditable={false}
      data-testid="board-embed-block"
    >
      {!boardId ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <LayoutGrid className="w-4 h-4 text-primary" />
              <span>Embed Live Board Snapshot</span>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={deleteNode}
                title="Remove board block"
                className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {canEdit ? (
            isTreeError ? (
              <QueryError
                compact
                message="Couldn't load boards."
                onRetry={() => void refetchTree()}
              />
            ) : isTreeLoading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading boards…
              </div>
            ) : boardOptions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No boards available in this workspace.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto">
                {boardOptions.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => updateAttributes({ boardId: b.id })}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-border/60 hover:border-primary/40 hover:bg-muted/50 text-left text-xs cursor-pointer"
                  >
                    <span className="font-semibold truncate">{b.name}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0">
                      {b.projectName}
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : (
            <p className="text-xs text-muted-foreground italic">Empty board embed block</p>
          )}
        </div>
      ) : isBoardError ? (
        <QueryError
          compact
          message="Couldn't load embedded board."
          onRetry={() => void refetchBoard()}
        />
      ) : isBoardLoading || !boardFull ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading board snapshot…
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <LayoutGrid className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm font-bold truncate">
                {boardFull.board?.name || boardFull.name || 'Board'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void refetchBoard()}
                title="Refresh board snapshot"
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <Link
                to={`/b/${boardId}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors"
              >
                <span>Open Board</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
              {canEdit && (
                <button
                  type="button"
                  onClick={deleteNode}
                  title="Remove board block"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {(boardFull.lists || []).slice(0, 6).map((list: any) => (
              <div
                key={list.id}
                className="rounded-lg border border-border/60 bg-muted/30 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="truncate">{list.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-background border border-border text-[10px]">
                    {(list.cards || []).length}
                  </span>
                </div>
                {(list.cards || []).slice(0, 2).map((c: any) => (
                  <p key={c.id} className="text-[11px] text-muted-foreground truncate">
                    • {c.title}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const BoardEmbedExtension = Node.create({
  name: 'boardEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      boardId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-board-id'),
        renderHTML: (attrs) => (attrs.boardId ? { 'data-board-id': attrs.boardId } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="board-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'board-embed' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BoardEmbedView);
  },
});
