import React, { useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CreditCard, ExternalLink, Loader2, RefreshCw, Search, Trash2 } from 'lucide-react';
import { api, linkCardToDoc } from '../../../lib/api';
import { searchService } from '../../../lib/searchService';
import { QueryError } from '../../common/QueryError';
import { toast } from 'sonner';

interface SearchCardResult {
  id: string;
  key?: string;
  title: string;
  boardId?: string;
  boardName?: string;
  type?: string;
}

const CardEmbedView: React.FC<NodeViewProps> = ({ node, updateAttributes, deleteNode, editor }) => {
  const cardId = node.attrs.cardId as string | null;
  const docId = (editor.storage as { docContext?: { docId?: string } })?.docContext?.docId;
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const canEdit = editor.isEditable;

  const {
    data: card,
    isLoading: isCardLoading,
    isError: isCardError,
    refetch: refetchCard,
  } = useQuery({
    queryKey: ['card', cardId],
    queryFn: async () => (await api.get(`/cards/${cardId}`)).data,
    enabled: !!cardId,
  });

  const {
    data: searchResults = [],
    isLoading: isSearchLoading,
    isError: isSearchError,
    refetch: refetchSearch,
  } = useQuery({
    queryKey: ['doc-card-embed-search', searchTerm],
    queryFn: async () => {
      if (searchTerm.trim().length >= 2) {
        const res = await searchService.search(searchTerm.trim());
        return (Array.isArray(res) ? res : []).filter((r: SearchCardResult) => r.type === 'card');
      }
      const res = await api.get('/cards/my-tasks?limit=8');
      const list = Array.isArray(res.data) ? res.data : res.data?.cards || res.data?.tasks || [];
      return list as SearchCardResult[];
    },
    enabled: !cardId && canEdit,
  });

  const handlePickCard = async (pickedId: string) => {
    updateAttributes({ cardId: pickedId });
    if (docId) {
      try {
        await linkCardToDoc(docId, pickedId);
        void queryClient.invalidateQueries({ queryKey: ['doc', docId] });
      } catch {
        toast.error('Card embedded, but failed to update linked cards list');
      }
    }
  };

  return (
    <NodeViewWrapper
      className="my-3 rounded-xl border border-border bg-card/90 p-3 shadow-2xs not-prose"
      contentEditable={false}
      data-testid="card-embed-block"
    >
      {!cardId ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <CreditCard className="w-4 h-4 text-primary" />
              <span>Embed Live Task Card</span>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={deleteNode}
                title="Remove card block"
                className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {canEdit ? (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search cards by title or key (e.g. BCW-12)..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-input bg-background text-xs outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              {isSearchError ? (
                <QueryError
                  compact
                  message="Couldn't load cards."
                  onRetry={() => void refetchSearch()}
                />
              ) : isSearchLoading ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading cards…
                </div>
              ) : searchResults.length === 0 ? (
                <p className="text-xs text-muted-foreground py-1">No matching cards found.</p>
              ) : (
                <div className="max-h-44 overflow-y-auto space-y-1">
                  {searchResults.map((c: SearchCardResult) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => void handlePickCard(c.id)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-muted/70 transition-colors cursor-pointer"
                    >
                      <span className="truncate font-medium">
                        {c.key ? (
                          <span className="font-mono text-primary mr-1.5">{c.key}</span>
                        ) : null}
                        {c.title}
                      </span>
                      {c.boardName && (
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {c.boardName}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-muted-foreground italic">Empty card embed block</p>
          )}
        </div>
      ) : isCardError ? (
        <QueryError
          compact
          message="Couldn't load embedded card."
          onRetry={() => void refetchCard()}
        />
      ) : isCardLoading || !card ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading card…
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CreditCard className="w-4 h-4 text-primary shrink-0" />
              {card.key && (
                <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono text-[10px] font-semibold">
                  {card.key}
                </span>
              )}
              <span className="text-sm font-semibold text-foreground truncate">{card.title}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {card.listName && <span>List: {card.listName}</span>}
              {card.stage?.name && (
                <span className="px-1.5 py-0.5 rounded-full bg-muted border border-border text-[10px]">
                  {card.stage.name}
                </span>
              )}
              {card.priority?.name && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px]">
                  {card.priority.name}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void refetchCard()}
              title="Refresh card status"
              className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <Link
              to={`/cards/${card.id}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors"
            >
              <span>Open</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            {canEdit && (
              <button
                type="button"
                onClick={deleteNode}
                title="Remove card block"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const CardEmbedExtension = Node.create({
  name: 'cardEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      cardId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-card-id'),
        renderHTML: (attrs) => (attrs.cardId ? { 'data-card-id': attrs.cardId } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="card-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'card-embed' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CardEmbedView);
  },
});
