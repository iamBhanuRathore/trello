import React, { useEffect, useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Play, RotateCcw, Terminal, Trash2 } from 'lucide-react';

interface SandboxResultMessage {
  source: 'boardly-code-runner';
  runId: string;
  logs: Array<{ level: string; text: string }>;
  error: string | null;
  durationMs: number;
}

function buildSandboxHtml(runId: string, userCode: string): string {
  const payload = JSON.stringify({ runId, code: userCode }).replace(/</g, '\\u003c');
  const workerLines = [
    'const logs = [];',
    'const fmt = (v) => {',
    '  if (typeof v === "string") return v;',
    '  try { return JSON.stringify(v); } catch { return String(v); }',
    '};',
    'const send = (level) => (...args) => logs.push({ level, text: args.map(fmt).join(" ") });',
    'self.console = { log: send("log"), info: send("info"), warn: send("warn"), error: send("error") };',
    'self.onmessage = async (ev) => {',
    '  const t0 = performance.now();',
    '  try {',
    '    const fn = new Function("return (async () => {" + String.fromCharCode(10) + ev.data + String.fromCharCode(10) + "})()");',
    '    const ret = await fn();',
    '    if (ret !== undefined) logs.push({ level: "result", text: "=> " + fmt(ret) });',
    '    self.postMessage({ logs, error: null, durationMs: Math.round(performance.now() - t0) });',
    '  } catch (err) {',
    '    self.postMessage({ logs, error: err && err.message ? err.message : String(err), durationMs: Math.round(performance.now() - t0) });',
    '  }',
    '};',
  ].join('\n');

  return `<!doctype html><html><body><script>
const { runId, code } = ${payload};
const workerCode = ${JSON.stringify(workerLines)};
const blob = new Blob([workerCode], { type: 'application/javascript' });
const url = URL.createObjectURL(blob);
const worker = new Worker(url);
const timer = setTimeout(() => {
  worker.terminate();
  URL.revokeObjectURL(url);
  parent.postMessage({ source: 'boardly-code-runner', runId, logs: [], error: 'Execution timed out after 2000ms', durationMs: 2000 }, '*');
}, 2000);
worker.onmessage = (e) => {
  clearTimeout(timer);
  worker.terminate();
  URL.revokeObjectURL(url);
  parent.postMessage({ source: 'boardly-code-runner', runId, ...e.data }, '*');
};
worker.onerror = (e) => {
  clearTimeout(timer);
  worker.terminate();
  URL.revokeObjectURL(url);
  parent.postMessage({ source: 'boardly-code-runner', runId, logs: [], error: e.message || 'Worker error', durationMs: 0 }, '*');
};
worker.postMessage(code);
</script></body></html>`;
}

const CodeRunnerEmbedView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const code = (node.attrs.code as string) || '';
  const canEdit = editor.isEditable;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeRunIdRef = useRef<string | null>(null);

  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<Array<{ level: string; text: string }>>([]);
  const [runError, setRunError] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as SandboxResultMessage | undefined;
      if (
        !data ||
        data.source !== 'boardly-code-runner' ||
        data.runId !== activeRunIdRef.current ||
        event.source !== iframeRef.current?.contentWindow
      ) {
        return;
      }
      activeRunIdRef.current = null;
      setRunning(false);
      setOutput(data.logs || []);
      setRunError(data.error || null);
      setDurationMs(data.durationMs ?? null);
      if (iframeRef.current) {
        iframeRef.current.remove();
        iframeRef.current = null;
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      iframeRef.current?.remove();
      iframeRef.current = null;
    };
  }, []);

  const handleRun = () => {
    iframeRef.current?.remove();
    const runId = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    activeRunIdRef.current = runId;
    setRunning(true);
    setRunError(null);
    setOutput([]);

    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.display = 'none';
    iframe.srcdoc = buildSandboxHtml(runId, code);
    iframeRef.current = iframe;
    document.body.appendChild(iframe);
  };

  const handleClear = () => {
    setOutput([]);
    setRunError(null);
    setDurationMs(null);
  };

  return (
    <NodeViewWrapper
      className="my-3 rounded-xl border border-border bg-card/90 p-3.5 shadow-2xs space-y-2.5 not-prose"
      contentEditable={false}
      data-testid="code-runner-block"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <Terminal className="w-4 h-4 text-primary" />
          <span>Code Runner (Sandboxed JS)</span>
          {durationMs !== null && (
            <span className="text-[10px] font-mono text-muted-foreground">({durationMs}ms)</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3 h-3" />
            <span>{running ? 'Running…' : 'Run'}</span>
          </button>
          {(output.length > 0 || runError) && (
            <button
              type="button"
              onClick={handleClear}
              title="Clear output"
              className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={deleteNode}
              title="Remove code runner block"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <textarea
        value={code}
        onChange={(e) => canEdit && updateAttributes({ code: e.target.value })}
        readOnly={!canEdit}
        rows={5}
        aria-label="JavaScript code runner source"
        className="w-full p-2.5 rounded-lg border border-input bg-background font-mono text-xs outline-none focus:ring-1 focus:ring-primary resize-y"
        placeholder="console.log('Hello Boardly');"
      />

      {(output.length > 0 || runError) && (
        <div
          data-testid="code-runner-output"
          className="rounded-lg border border-border/70 bg-muted/40 p-2.5 font-mono text-xs space-y-1 max-h-40 overflow-y-auto"
        >
          {output.map((entry, idx) => (
            <div
              key={idx}
              className={
                entry.level === 'error'
                  ? 'text-rose-500'
                  : entry.level === 'warn'
                    ? 'text-amber-500'
                    : entry.level === 'result'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-foreground'
              }
            >
              {entry.text}
            </div>
          ))}
          {runError && <div className="text-rose-500">Error: {runError}</div>}
        </div>
      )}
    </NodeViewWrapper>
  );
};

export const CodeRunnerExtension = Node.create({
  name: 'codeRunnerEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      code: {
        default: 'console.log("Hello Boardly");',
        parseHTML: (el) => el.getAttribute('data-code') || '',
        renderHTML: (attrs) => ({ 'data-code': attrs.code || '' }),
      },
      language: {
        default: 'javascript',
        parseHTML: (el) => el.getAttribute('data-language') || 'javascript',
        renderHTML: (attrs) => ({ 'data-language': attrs.language || 'javascript' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="code-runner-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'code-runner-embed' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeRunnerEmbedView);
  },
});
