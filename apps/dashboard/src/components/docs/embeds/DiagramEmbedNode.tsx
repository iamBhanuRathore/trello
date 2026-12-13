import React, { useEffect, useId, useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import mermaid from 'mermaid';
import { GitFork, Trash2, AlertTriangle } from 'lucide-react';

let mermaidInitialized = false;
function ensureMermaidInit() {
  if (mermaidInitialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'default',
  });
  mermaidInitialized = true;
}

const DiagramEmbedView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const code = (node.attrs.code as string) || '';
  const mode = (node.attrs.mode as 'split' | 'preview' | 'code') || 'split';
  const canEdit = editor.isEditable;
  const effectiveMode = canEdit ? mode : 'preview';

  const reactId = useId().replace(/[:]/g, '_');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (effectiveMode === 'code') return;

    const renderDiagram = async () => {
      if (!code.trim()) {
        if (containerRef.current) containerRef.current.replaceChildren();
        setRenderError(null);
        return;
      }
      try {
        ensureMermaidInit();
        const { svg } = await mermaid.render(`boardly_mermaid_${reactId}_${Date.now()}`, code);
        if (cancelled || !containerRef.current) return;
        const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const svgEl = parsed.documentElement;
        if (svgEl && svgEl.nodeName.toLowerCase() === 'svg') {
          svgEl.setAttribute('style', 'max-width: 100%; height: auto;');
          containerRef.current.replaceChildren(document.importNode(svgEl, true));
          setRenderError(null);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        setRenderError(err instanceof Error ? err.message : 'Invalid Mermaid syntax');
      }
    };

    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [code, effectiveMode, reactId]);

  return (
    <NodeViewWrapper
      className="my-3 rounded-xl border border-border bg-card/90 p-3.5 shadow-2xs space-y-2.5 not-prose"
      contentEditable={false}
      data-testid="diagram-embed-block"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <GitFork className="w-4 h-4 text-primary" />
          <span>Mermaid Diagram</span>
        </div>
        <div className="flex items-center gap-1">
          {canEdit && (
            <>
              {(['split', 'preview', 'code'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateAttributes({ mode: m })}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize cursor-pointer ${
                    effectiveMode === m
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {m}
                </button>
              ))}
              <button
                type="button"
                onClick={deleteNode}
                title="Remove diagram block"
                className="ml-1 p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      <div
        className={`grid gap-3 ${
          effectiveMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {(effectiveMode === 'split' || effectiveMode === 'code') && canEdit && (
          <textarea
            value={code}
            onChange={(e) => updateAttributes({ code: e.target.value })}
            rows={6}
            aria-label="Mermaid diagram source"
            className="w-full p-2.5 rounded-lg border border-input bg-background font-mono text-xs outline-none focus:ring-1 focus:ring-primary resize-y"
            placeholder="flowchart LR&#10;  A --> B"
          />
        )}

        {(effectiveMode === 'split' || effectiveMode === 'preview') && (
          <div className="rounded-lg border border-border/60 bg-background p-3 min-h-[120px] flex flex-col justify-center overflow-x-auto">
            {renderError ? (
              <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-mono break-words">{renderError}</span>
              </div>
            ) : (
              <div
                ref={containerRef}
                data-testid="diagram-preview"
                className="flex justify-center"
              />
            )}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const DiagramEmbedExtension = Node.create({
  name: 'diagramEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      code: {
        default: 'flowchart LR\n  A[Spec] --> B[Build]\n  B --> C[Ship]',
        parseHTML: (el) => el.getAttribute('data-code') || '',
        renderHTML: (attrs) => ({ 'data-code': attrs.code || '' }),
      },
      mode: {
        default: 'split',
        parseHTML: (el) => el.getAttribute('data-mode') || 'split',
        renderHTML: (attrs) => ({ 'data-mode': attrs.mode || 'split' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="diagram-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'diagram-embed' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DiagramEmbedView);
  },
});
