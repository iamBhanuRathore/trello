import React, { useEffect, useMemo, useState } from 'react';
import {
  Heading2,
  Heading3,
  List,
  CheckSquare,
  Code2,
  CreditCard,
  LayoutGrid,
  GitFork,
  Terminal,
} from 'lucide-react';
import type { Editor } from '@tiptap/react';

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  Icon: React.ComponentType<{ className?: string }>;
  run: (editor: Editor) => void;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'heading2',
    label: 'Heading 2',
    description: 'Medium section heading',
    keywords: ['h2', 'heading', 'title'],
    Icon: Heading2,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'heading3',
    label: 'Heading 3',
    description: 'Sub-section heading',
    keywords: ['h3', 'subheading'],
    Icon: Heading3,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bulletList',
    label: 'Bullet List',
    description: 'Simple bulleted list',
    keywords: ['ul', 'list', 'bullet'],
    Icon: List,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'taskList',
    label: 'Task Checklist',
    description: 'Interactive to-do checkboxes',
    keywords: ['todo', 'check', 'checklist', 'task'],
    Icon: CheckSquare,
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    id: 'codeBlock',
    label: 'Code Block',
    description: 'Formatted syntax snippet',
    keywords: ['code', 'snippet', 'pre'],
    Icon: Code2,
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: 'cardEmbed',
    label: 'Live Task Card',
    description: 'Embed an interactive Boardly card',
    keywords: ['card', 'task', 'ticket', 'embed'],
    Icon: CreditCard,
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertContent({ type: 'cardEmbed', attrs: { cardId: null } })
        .run(),
  },
  {
    id: 'boardEmbed',
    label: 'Live Board Snapshot',
    description: 'Embed column counts and top cards',
    keywords: ['board', 'kanban', 'embed'],
    Icon: LayoutGrid,
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertContent({ type: 'boardEmbed', attrs: { boardId: null } })
        .run(),
  },
  {
    id: 'diagramEmbed',
    label: 'Mermaid Diagram',
    description: 'Collaborative flowchart / sequence diagram',
    keywords: ['diagram', 'mermaid', 'flowchart', 'chart'],
    Icon: GitFork,
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'diagramEmbed',
          attrs: {
            code: 'flowchart LR\n  A[Spec] --> B[Build]\n  B --> C[Ship]',
            mode: 'split',
          },
        })
        .run(),
  },
  {
    id: 'codeRunnerEmbed',
    label: 'Code Runner (JS)',
    description: 'Sandboxed executable JavaScript block',
    keywords: ['run', 'runner', 'js', 'javascript', 'playground'],
    Icon: Terminal,
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'codeRunnerEmbed',
          attrs: {
            code: '// Runs inside a sandboxed Web Worker\nconst items = [1, 2, 3];\nconsole.log("Sum:", items.reduce((a, b) => a + b, 0));',
            language: 'javascript',
          },
        })
        .run(),
  },
];

interface SlashCommandMenuProps {
  editor: Editor;
  query: string;
  open: boolean;
  onClose: () => void;
  onSelectRun: (item: SlashCommandItem) => void;
}

export const SlashCommandMenu: React.FC<SlashCommandMenuProps> = ({
  editor,
  query,
  open,
  onClose,
  onSelectRun,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q))
    );
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (filtered.length ? (idx + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) =>
          filtered.length ? (idx - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        onSelectRun(filtered[activeIndex]!);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, filtered, activeIndex, onClose, onSelectRun]);

  if (!open) return null;

  return (
    <div
      role="listbox"
      aria-label="Insert block menu"
      className="z-30 w-full max-w-xs rounded-xl border border-border bg-popover text-popover-foreground shadow-lg p-1.5 space-y-0.5"
    >
      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Insert Block {query ? `— "${query}"` : ''}
      </p>
      {filtered.length === 0 ? (
        <p className="px-2 py-2 text-xs text-muted-foreground">No matching blocks</p>
      ) : (
        filtered.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={idx === activeIndex}
            onMouseEnter={() => setActiveIndex(idx)}
            onClick={() => {
              onSelectRun(item);
              void editor;
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
              idx === activeIndex ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60'
            }`}
          >
            <item.Icon className="w-4 h-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold truncate">{item.label}</span>
              <span className="block text-[10px] text-muted-foreground truncate">
                {item.description}
              </span>
            </span>
          </button>
        ))
      )}
    </div>
  );
};
