import { useRef, useState } from 'react';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Label } from '@boardly/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@boardly/ui/select';
import { API_MODULES, type ApiModuleId } from '@boardly/shared-types';
import { InboundEntityPicker } from './InboundEntityPicker';

interface Props {
  pending: boolean;
  onCancel: () => void;
  onSubmit: (input: {
    label?: string;
    targetModule: ApiModuleId;
    defaultRefId: string | null;
  }) => void;
}

/** Inline create panel — the tab scrolls, so the destination picker is never boxed. */
export function InboundCreateForm({ pending, onCancel, onSubmit }: Props) {
  const [label, setLabel] = useState('');
  const [module, setModule] = useState<ApiModuleId>('cards');
  const [defaultRefId, setDefaultRefId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit({ label: label.trim() || undefined, targetModule: module, defaultRefId });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') {
      // Let an open Select/popup close itself first.
      const target = event.target as HTMLElement;
      if (target.getAttribute('aria-expanded') === 'true') return;
      if (pending) return;
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  return (
    <section
      className="rounded-2xl border border-primary/20 bg-card/80 p-4 shadow-xs sm:p-5"
      aria-label="New inbound URL"
    >
      <div className="mb-4 space-y-1 border-b pb-4">
        <h2 className="text-sm font-semibold">New inbound URL</h2>
        <p className="text-xs text-muted-foreground">
          POST JSON to the generated tokenized URL. The token can be copied again later from this
          tab.
        </p>
      </div>

      <form ref={formRef} onSubmit={submit} onKeyDown={handleKeyDown} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <div className="space-y-1.5">
            <Label htmlFor="inbound-label" className="text-xs font-medium">
              Label
            </Label>
            <Input
              id="inbound-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Website contact form"
              className="h-9 text-sm"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Creates</Label>
            <Select
              value={module}
              onValueChange={(v) => {
                setModule(v as ApiModuleId);
                setDefaultRefId(null);
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {API_MODULES.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {module !== 'users' && (
          <InboundEntityPicker module={module} value={defaultRefId} onChange={setDefaultRefId} />
        )}
        {module === 'users' && (
          <p className="rounded-lg border bg-muted/20 p-3 text-[11px] text-muted-foreground">
            People are matched by <code>email</code>. The default status is <code>active</code>;
            send <code>"status": "invited"</code> to email an invite, or <code>"deactivated"</code>{' '}
            to offboard. Only the <code>member</code> and <code>viewer</code> roles can be assigned.
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-muted-foreground">
            <kbd className="rounded border bg-muted px-1">Ctrl</kbd>/
            <kbd className="rounded border bg-muted px-1">⌘</kbd> +{' '}
            <kbd className="rounded border bg-muted px-1">Enter</kbd> to create ·{' '}
            <kbd className="rounded border bg-muted px-1">Esc</kbd> to cancel
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="text-xs" disabled={pending}>
              {pending ? 'Creating…' : 'Create URL'}
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}
