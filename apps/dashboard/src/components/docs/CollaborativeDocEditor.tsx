import React, { useCallback, useEffect, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { NodeSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import type * as Y from 'yjs';
import { Bold, Italic, Heading2, List, CheckSquare, Code2, Undo2, Redo2, Plus } from 'lucide-react';
import { Button } from '@boardly/ui/button';
import { SlashCommandMenu, type SlashCommandItem } from './SlashCommandMenu';
import { CardEmbedExtension } from './embeds/CardEmbedNode';
import { BoardEmbedExtension } from './embeds/BoardEmbedNode';
import { DiagramEmbedExtension } from './embeds/DiagramEmbedNode';
import { CodeRunnerExtension } from './embeds/CodeRunnerEmbedNode';

interface CollaborativeDocEditorProps {
  docId: string;
  ydoc: Y.Doc;
  providerShim: { awareness: unknown };
  localUser: { name: string; color: string };
  readOnly: boolean;
}

export const CollaborativeDocEditor: React.FC<CollaborativeDocEditorProps> = ({
  docId,
  ydoc,
  providerShim,
  localUser,
  readOnly,
}) => {
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashTriggerViaButton, setSlashTriggerViaButton] = useState(false);

  const detectSlashTrigger = useCallback((ed: NonNullable<ReturnType<typeof useEditor>>) => {
    if (!ed.isEditable) return;
    const { $from, empty } = ed.state.selection;
    if (!empty) {
      setSlashOpen(false);
      return;
    }
    const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\ufffc', '\ufffc');
    const match = /^\/([a-zA-Z0-9 ]*)$/.exec(textBefore);
    if (match) {
      setSlashTriggerViaButton(false);
      setSlashQuery(match[1] || '');
      setSlashOpen(true);
    } else {
      setSlashOpen((prev) => (prev ? false : prev));
    }
  }, []);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ undoRedo: false }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Placeholder.configure({
          placeholder: readOnly
            ? 'Read-only document'
            : "Type '/' for blocks, or start writing collaboratively…",
        }),
        Collaboration.configure({ document: ydoc, field: 'default' }),
        CollaborationCaret.configure({
          provider: providerShim,
          user: localUser,
        }),
        CardEmbedExtension,
        BoardEmbedExtension,
        DiagramEmbedExtension,
        CodeRunnerExtension,
      ],
      editable: !readOnly,
      editorProps: {
        attributes: {
          class:
            'boardly-doc-editor prose prose-sm dark:prose-invert max-w-none min-h-[320px] p-4 rounded-xl border border-border/80 bg-background/60 focus:outline-none',
          'data-testid': 'collaborative-doc-editor',
        },
      },
      onUpdate: ({ editor: ed }) => detectSlashTrigger(ed),
      onSelectionUpdate: ({ editor: ed }) => detectSlashTrigger(ed),
    },
    [ydoc, providerShim]
  );

  useEffect(() => {
    if (!editor) return;
    (editor.storage as unknown as { docContext?: { docId: string } }).docContext = { docId };
  }, [editor, docId]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!readOnly);
  }, [editor, readOnly]);

  useEffect(() => {
    if (!editor) return;
    editor.commands.updateUser(localUser);
  }, [editor, localUser]);

  const handleSelectSlashCommand = useCallback(
    (item: SlashCommandItem) => {
      if (!editor) return;
      if (!slashTriggerViaButton) {
        const { $from } = editor.state.selection;
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\ufffc', '\ufffc');
        if (/^\/([a-zA-Z0-9 ]*)$/.test(textBefore)) {
          const from = $from.pos - textBefore.length;
          editor.chain().focus().deleteRange({ from, to: $from.pos }).run();
        }
      } else if (editor.state.selection instanceof NodeSelection) {
        editor.chain().focus().setTextSelection(editor.state.selection.to).run();
      }
      setSlashOpen(false);
      setSlashQuery('');
      setSlashTriggerViaButton(false);
      item.run(editor);
    },
    [editor, slashTriggerViaButton]
  );

  if (!editor) return null;

  return (
    <div className="space-y-3 relative">
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-xl bg-muted/40 border border-border/70 text-xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            title="Heading 2"
            aria-label="Heading 2"
          >
            <Heading2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold"
            aria-label="Bold"
          >
            <Bold className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic"
            aria-label="Italic"
          >
            <Italic className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bullet List"
            aria-label="Bullet List"
          >
            <List className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            title="Task Checklist"
            aria-label="Task Checklist"
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            title="Code Block"
            aria-label="Code Block"
          >
            <Code2 className="w-3.5 h-3.5" />
          </Button>
          <div className="h-4 w-px bg-border mx-0.5" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().undo().run()}
            title="Undo (yours)"
            aria-label="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => editor.chain().focus().redo().run()}
            title="Redo (yours)"
            aria-label="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </Button>
          <div className="ml-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 gap-1 text-xs"
              onClick={() => {
                setSlashTriggerViaButton(true);
                setSlashQuery('');
                setSlashOpen((prev) => !prev);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Insert Block</span>
            </Button>
          </div>
        </div>
      )}

      {slashOpen && !readOnly && (
        <div className="relative z-30">
          <div className="absolute left-0 top-0 w-full max-w-xs">
            <SlashCommandMenu
              editor={editor}
              query={slashQuery}
              open={slashOpen}
              onClose={() => {
                setSlashOpen(false);
                setSlashQuery('');
                setSlashTriggerViaButton(false);
              }}
              onSelectRun={handleSelectSlashCommand}
            />
          </div>
        </div>
      )}

      <EditorContent editor={editor} />
    </div>
  );
};
