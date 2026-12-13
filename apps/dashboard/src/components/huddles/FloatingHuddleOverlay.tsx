import React, { useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  PhoneOff,
  Minimize2,
  Maximize2,
  Users,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useHuddleStore } from '../../store/huddleStore';
import { useHuddleController } from '../../hooks/useHuddleController';

const VideoTile: React.FC<{ stream: MediaStream; label: string; muted?: boolean }> = ({
  stream,
  label,
  muted = false,
}) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);

  return (
    <div className="relative rounded-lg overflow-hidden bg-slate-950 border border-border/60 aspect-video">
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className="w-full h-full object-contain"
      />
      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium">
        {label}
      </span>
    </div>
  );
};

export const FloatingHuddleOverlay: React.FC = () => {
  const userId = useAuthStore((s) => s.user?.id);
  const target = useHuddleStore((s) => s.target);
  const room = useHuddleStore((s) => s.room);
  const isMuted = useHuddleStore((s) => s.isMuted);
  const isVideoOn = useHuddleStore((s) => s.isVideoOn);
  const isScreenSharing = useHuddleStore((s) => s.isScreenSharing);
  const isMinimized = useHuddleStore((s) => s.isMinimized);
  const connectionStatus = useHuddleStore((s) => s.connectionStatus);
  const mediaNotice = useHuddleStore((s) => s.mediaNotice);
  const toggleMinimized = useHuddleStore((s) => s.toggleMinimized);

  const {
    localStream,
    screenStream,
    remoteStreams,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    leaveHuddle,
  } = useHuddleController();

  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    if (!room?.startedAt) {
      setElapsedSec(0);
      return;
    }
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - room.startedAt) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [room?.startedAt]);

  if (!target) return null;

  const participants = room?.participants || [];
  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const title = room?.title || target.title;

  if (isMinimized) {
    return (
      <div
        data-testid="floating-huddle-mini"
        className="fixed bottom-20 right-4 sm:right-5 z-40 max-w-[calc(100vw-2rem)] flex items-center gap-2 px-3 py-2 rounded-full bg-card border border-primary/40 shadow-xl"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
        <Headphones className="w-3.5 h-3.5 text-primary shrink-0" />
        <span className="text-xs font-semibold truncate max-w-[140px]">{title}</span>
        <span className="text-[10px] font-mono text-muted-foreground shrink-0">
          {participants.length} · {mins}:{secs}
        </span>
        <button
          type="button"
          onClick={() => void toggleMic()}
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          className={`p-1.5 rounded-full cursor-pointer ${
            isMuted ? 'bg-muted text-muted-foreground' : 'bg-emerald-500/15 text-emerald-600'
          }`}
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={toggleMinimized}
          aria-label="Expand huddle"
          title="Expand huddle"
          className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={leaveHuddle}
          aria-label="Leave huddle"
          title="Leave huddle"
          className="p-1.5 rounded-full bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const hasLocalVideo =
    !!screenStream?.getVideoTracks().length || !!localStream?.getVideoTracks().length;
  const remoteVideoEntries = Object.entries(remoteStreams).filter(
    ([, s]) => s.getVideoTracks().length > 0
  );

  return (
    <div
      data-testid="floating-huddle-overlay"
      className="fixed bottom-20 right-4 sm:right-5 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl bg-card border border-border shadow-2xl overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-border bg-muted/40 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              connectionStatus === 'connected'
                ? 'bg-emerald-500 animate-pulse'
                : 'bg-amber-500 animate-pulse'
            }`}
          />
          <Headphones className="w-4 h-4 text-primary shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">{title}</p>
            <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
              <Users className="w-3 h-3" />
              <span>
                {participants.length} {participants.length === 1 ? 'participant' : 'participants'} ·{' '}
                {mins}:{secs}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleMinimized}
          aria-label="Minimize huddle"
          title="Minimize huddle"
          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
        >
          <Minimize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Video / Screen Share Stage */}
      {(hasLocalVideo || remoteVideoEntries.length > 0) && (
        <div className="p-2.5 space-y-2 max-h-56 overflow-y-auto bg-muted/20 border-b border-border">
          {screenStream && screenStream.getVideoTracks().length > 0 && (
            <VideoTile stream={screenStream} label="Your screen share" muted />
          )}
          {!screenStream && localStream && localStream.getVideoTracks().length > 0 && (
            <VideoTile stream={localStream} label="You" muted />
          )}
          {remoteVideoEntries.map(([peerId, stream]) => {
            const peerName = participants.find((p) => p.userId === peerId)?.name || 'Teammate';
            return <VideoTile key={peerId} stream={stream} label={peerName} />;
          })}
        </div>
      )}

      {/* Participant List */}
      <div className="p-3 space-y-2 max-h-44 overflow-y-auto">
        {mediaNotice && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2 py-1">
            {mediaNotice}
          </p>
        )}

        <div className="space-y-1.5">
          {participants.map((p) => {
            const isSelf = p.userId === userId;
            const initials = (p.name || 'U')
              .split(' ')
              .map((part) => part[0])
              .join('')
              .toUpperCase()
              .slice(0, 2);
            return (
              <div
                key={p.userId}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-muted/40 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-full bg-primary/15 text-primary font-bold text-[10px] flex items-center justify-center shrink-0">
                    {p.avatarUrl ? (
                      <img
                        src={p.avatarUrl}
                        alt={p.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                  <span className="font-medium truncate">
                    {p.name}
                    {isSelf ? ' (You)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground">
                  {p.isScreenSharing && (
                    <MonitorUp
                      className="w-3.5 h-3.5 text-emerald-500"
                      aria-label="Sharing screen"
                    />
                  )}
                  {p.isVideoOn && <Video className="w-3.5 h-3.5 text-sky-500" />}
                  {p.isMuted ? (
                    <MicOff className="w-3.5 h-3.5 text-rose-500" aria-label="Muted" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-emerald-500" aria-label="Unmuted" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="px-3 py-2.5 border-t border-border bg-muted/30 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void toggleMic()}
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={isMuted ? 'Unmute' : 'Mute'}
            className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
              isMuted
                ? 'border-border bg-background text-muted-foreground hover:text-foreground'
                : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => void toggleCamera()}
            aria-label={isVideoOn ? 'Turn camera off' : 'Turn camera on'}
            title={isVideoOn ? 'Turn camera off' : 'Turn camera on'}
            className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
              isVideoOn
                ? 'border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            }`}
          >
            {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => void toggleScreenShare()}
            aria-label={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
            title={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
            className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
              isScreenSharing
                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            }`}
          >
            {isScreenSharing ? (
              <MonitorOff className="w-4 h-4" />
            ) : (
              <MonitorUp className="w-4 h-4" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={leaveHuddle}
          aria-label="Leave huddle"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
};
