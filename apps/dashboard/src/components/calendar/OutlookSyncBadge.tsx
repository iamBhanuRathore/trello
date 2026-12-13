import { Mail, Link2, Unlink, RefreshCw } from 'lucide-react';
import type { GoogleStatus } from '../../lib/calendarService';

interface OutlookSyncBadgeProps {
  outlookStatus?: GoogleStatus;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync: () => void;
  isSyncing: boolean;
}

export function OutlookSyncBadge({
  outlookStatus,
  onConnect,
  onDisconnect,
  onSync,
  isSyncing,
}: OutlookSyncBadgeProps) {
  if (!outlookStatus) return null;
  if (!outlookStatus.configured) {
    return (
      <span
        title="Set MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET / CALENDAR_TOKEN_KEY to enable"
        className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border text-[11px] text-muted-foreground"
      >
        <Mail className="w-3.5 h-3.5" />
        Outlook sync off
      </span>
    );
  }
  if (!outlookStatus.connected) {
    return (
      <button
        type="button"
        onClick={onConnect}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-semibold hover:bg-sky-500/20 transition-all cursor-pointer"
      >
        <Link2 className="w-3.5 h-3.5" />
        Connect Outlook
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-xl border border-sky-500/30 bg-sky-500/5 text-[11px]">
      <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
      <span className="font-semibold text-sky-700 dark:text-sky-300 max-w-[140px] truncate hidden sm:inline">
        {outlookStatus.connection?.email || 'Outlook connected'}
      </span>
      <button
        type="button"
        onClick={onSync}
        disabled={isSyncing}
        aria-label="Sync Outlook Calendar"
        title="Sync Outlook Calendar"
        className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
      </button>
      <button
        type="button"
        onClick={onDisconnect}
        aria-label="Disconnect Outlook Calendar"
        title="Disconnect Outlook Calendar"
        className="p-1 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
      >
        <Unlink className="w-3.5 h-3.5" />
      </button>
    </span>
  );
}
