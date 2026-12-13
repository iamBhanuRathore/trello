import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { huddleRoomId, type HuddleRoomState, type HuddleSignalKind } from '@boardly/shared-types';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useHuddleStore } from '../store/huddleStore';

const WS_URL = import.meta.env.VITE_API_URL
  ? String(import.meta.env.VITE_API_URL).replace(/^http/, 'ws')
  : 'ws://localhost:3001/v1';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function useHuddleController() {
  const userId = useAuthStore((s) => s.user?.id);
  const target = useHuddleStore((s) => s.target);
  const room = useHuddleStore((s) => s.room);
  const isMuted = useHuddleStore((s) => s.isMuted);
  const isVideoOn = useHuddleStore((s) => s.isVideoOn);
  const isScreenSharing = useHuddleStore((s) => s.isScreenSharing);

  const setRoom = useHuddleStore((s) => s.setRoom);
  const setOrgRooms = useHuddleStore((s) => s.setOrgRooms);
  const upsertOrgRoom = useHuddleStore((s) => s.upsertOrgRoom);
  const setMediaFlags = useHuddleStore((s) => s.setMediaFlags);
  const setConnectionStatus = useHuddleStore((s) => s.setConnectionStatus);
  const setMediaNotice = useHuddleStore((s) => s.setMediaNotice);
  const leaveStore = useHuddleStore((s) => s.leaveHuddle);

  const wsRef = useRef<WebSocket | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  // Poll active org huddle rooms so channel/board/doc headers show live badges
  const { data: activeRooms } = useQuery({
    queryKey: ['huddles', 'active'],
    queryFn: async () => (await api.get<HuddleRoomState[]>('/huddles/active')).data,
    enabled: !!userId,
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (Array.isArray(activeRooms)) {
      setOrgRooms(activeRooms);
    }
  }, [activeRooms, setOrgRooms]);

  const sendFrame = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const closePeer = useCallback((peerUserId: string) => {
    const pc = peersRef.current.get(peerUserId);
    if (pc) {
      pc.close();
      peersRef.current.delete(peerUserId);
    }
    pendingIceRef.current.delete(peerUserId);
    setRemoteStreams((prev) => {
      if (!(peerUserId in prev)) return prev;
      const next = { ...prev };
      delete next[peerUserId];
      return next;
    });
  }, []);

  const stopAllMedia = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setScreenStream(null);
  }, []);

  const attachCurrentTracks = useCallback((pc: RTCPeerConnection) => {
    const senders = pc.getSenders();
    const audioTrack = localStreamRef.current?.getAudioTracks()[0] || null;
    const videoTrack =
      screenStreamRef.current?.getVideoTracks()[0] ||
      localStreamRef.current?.getVideoTracks()[0] ||
      null;

    if (audioTrack && !senders.some((s) => s.track === audioTrack)) {
      pc.addTrack(audioTrack, localStreamRef.current!);
    }
    if (videoTrack && !senders.some((s) => s.track === videoTrack)) {
      const ownerStream = screenStreamRef.current?.getVideoTracks()[0]
        ? screenStreamRef.current!
        : localStreamRef.current!;
      pc.addTrack(videoTrack, ownerStream);
    }
  }, []);

  const getOrCreatePeer = useCallback(
    (peerUserId: string, roomId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peersRef.current.set(peerUserId, pc);
      attachCurrentTracks(pc);

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendFrame({
            action: 'huddle:signal',
            roomId,
            toUserId: peerUserId,
            kind: 'ice' as HuddleSignalKind,
            data: ev.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] || new MediaStream([ev.track]);
        setRemoteStreams((prev) => ({ ...prev, [peerUserId]: stream }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(peerUserId);
        }
      };

      return pc;
    },
    [attachCurrentTracks, closePeer, sendFrame]
  );

  // Sync WebRTC peer connections with room participants
  const reconcilePeers = useCallback(
    async (nextRoom: HuddleRoomState) => {
      if (!userId || typeof RTCPeerConnection === 'undefined') return;
      const remoteIds = new Set(
        nextRoom.participants.map((p) => p.userId).filter((id) => id !== userId)
      );

      for (const existingId of Array.from(peersRef.current.keys())) {
        if (!remoteIds.has(existingId)) closePeer(existingId);
      }

      for (const peerId of remoteIds) {
        const already = peersRef.current.has(peerId);
        const pc = getOrCreatePeer(peerId, nextRoom.roomId);
        // Deterministic offerer avoids SDP glare when two peers join together.
        if (!already && userId < peerId) {
          try {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            sendFrame({
              action: 'huddle:signal',
              roomId: nextRoom.roomId,
              toUserId: peerId,
              kind: 'offer',
              data: offer,
            });
          } catch {
            // Peer renegotiation may fail if closed mid-flight
          }
        }
      }
    },
    [closePeer, getOrCreatePeer, sendFrame, userId]
  );

  // Acquire audio lazily (listen-only fallback if hardware/permission absent)
  const ensureAudioTrack = useCallback(async () => {
    if (localStreamRef.current?.getAudioTracks().length) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Listen-only mode (media devices unavailable)');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      setLocalStream(stream);
      setMediaNotice(null);
      for (const pc of peersRef.current.values()) {
        attachCurrentTracks(pc);
      }
      return true;
    } catch {
      setMediaNotice('Listen-only mode (microphone unavailable or denied)');
      return false;
    }
  }, [attachCurrentTracks, setMediaNotice]);

  // WebSocket lifecycle for active huddle target
  useEffect(() => {
    const token =
      typeof window !== 'undefined' ? localStorage.getItem('boardly_access_token') : null;
    if (!target || !token || !userId) {
      return;
    }

    let closedByUs = false;
    const targetRoomId = huddleRoomId(target.scope, target.targetId);
    setConnectionStatus('connecting');

    void ensureAudioTrack();

    const ws = new WebSocket(`${WS_URL}/realtime/ws?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnectionStatus('connected');
      sendFrame({
        action: 'huddle:join',
        scope: target.scope,
        targetId: target.targetId,
        title: target.title,
        isMuted: useHuddleStore.getState().isMuted,
        isVideoOn: useHuddleStore.getState().isVideoOn,
      });
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        const payload = msg?.payload ?? msg;
        if (!payload) return;

        if (msg.type === 'huddle:joined' && payload.room) {
          setRoom(payload.room);
          upsertOrgRoom(payload.room);
          await reconcilePeers(payload.room);
        } else if (msg.type === 'huddle:room_state' && payload.room) {
          if (payload.room.roomId === targetRoomId) {
            setRoom(payload.room);
            upsertOrgRoom(payload.room);
            await reconcilePeers(payload.room);
          }
        } else if (msg.type === 'huddle:org_activity' && payload.room) {
          upsertOrgRoom(payload.room);
        } else if (
          msg.type === 'huddle:signal' &&
          payload.roomId === targetRoomId &&
          payload.fromUserId &&
          typeof RTCPeerConnection !== 'undefined'
        ) {
          const pc = getOrCreatePeer(payload.fromUserId, targetRoomId);
          if (payload.kind === 'offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.data));
            const queued = pendingIceRef.current.get(payload.fromUserId) || [];
            pendingIceRef.current.delete(payload.fromUserId);
            for (const cand of queued) await pc.addIceCandidate(new RTCIceCandidate(cand));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendFrame({
              action: 'huddle:signal',
              roomId: targetRoomId,
              toUserId: payload.fromUserId,
              kind: 'answer',
              data: answer,
            });
          } else if (payload.kind === 'answer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.data));
            const queued = pendingIceRef.current.get(payload.fromUserId) || [];
            pendingIceRef.current.delete(payload.fromUserId);
            for (const cand of queued) await pc.addIceCandidate(new RTCIceCandidate(cand));
          } else if (payload.kind === 'ice' && payload.data) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(payload.data));
            } else {
              const list = pendingIceRef.current.get(payload.fromUserId) || [];
              list.push(payload.data);
              pendingIceRef.current.set(payload.fromUserId, list);
            }
          }
        } else if (msg.type === 'error' && msg.code === 'FORBIDDEN') {
          toast.error(msg.message || 'Cannot join this huddle');
          leaveStore();
        }
      } catch {
        // Ignore malformed frames
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      if (!closedByUs) {
        setConnectionStatus('reconnecting');
      }
    };

    return () => {
      closedByUs = true;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: 'huddle:leave', roomId: targetRoomId }));
      }
      ws.close();
      wsRef.current = null;
      for (const peerId of Array.from(peersRef.current.keys())) closePeer(peerId);
      stopAllMedia();
    };
  }, [
    target,
    userId,
    closePeer,
    ensureAudioTrack,
    getOrCreatePeer,
    leaveStore,
    reconcilePeers,
    sendFrame,
    setConnectionStatus,
    setRoom,
    stopAllMedia,
    upsertOrgRoom,
  ]);

  const syncMediaState = useCallback(
    (patch: Partial<{ isMuted: boolean; isVideoOn: boolean; isScreenSharing: boolean }>) => {
      setMediaFlags(patch);
      if (room?.roomId) {
        sendFrame({ action: 'huddle:media_state', roomId: room.roomId, ...patch });
      }
    },
    [room?.roomId, sendFrame, setMediaFlags]
  );

  const toggleMic = useCallback(async () => {
    const nextMuted = !isMuted;
    if (!nextMuted) {
      const ok = await ensureAudioTrack();
      if (!ok) return;
    }
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    syncMediaState({ isMuted: nextMuted });
  }, [ensureAudioTrack, isMuted, syncMediaState]);

  const replaceOutgoingVideoTrack = useCallback(
    async (track: MediaStreamTrack | null, ownerStream: MediaStream | null) => {
      if (!room?.roomId) return;
      for (const [peerId, pc] of peersRef.current.entries()) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(track);
        } else if (track && ownerStream) {
          pc.addTrack(track, ownerStream);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendFrame({
              action: 'huddle:signal',
              roomId: room.roomId,
              toUserId: peerId,
              kind: 'offer',
              data: offer,
            });
          } catch {
            // Renegotiation best effort
          }
        }
      }
    },
    [room?.roomId, sendFrame]
  );

  const toggleCamera = useCallback(async () => {
    const nextVideo = !isVideoOn;
    if (nextVideo) {
      if (!navigator.mediaDevices?.getUserMedia) {
        toast.error('Camera not available in this browser');
        return;
      }
      try {
        const cam = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const track = cam.getVideoTracks()[0];
        if (!track) return;
        const base = localStreamRef.current || new MediaStream();
        base.getVideoTracks().forEach((t) => {
          t.stop();
          base.removeTrack(t);
        });
        base.addTrack(track);
        localStreamRef.current = base;
        setLocalStream(new MediaStream(base.getTracks()));
        if (!isScreenSharing) {
          await replaceOutgoingVideoTrack(track, base);
        }
        syncMediaState({ isVideoOn: true });
      } catch {
        toast.error('Camera access denied or unavailable');
      }
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      if (localStreamRef.current) {
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }
      if (!isScreenSharing) {
        await replaceOutgoingVideoTrack(null, null);
      }
      syncMediaState({ isVideoOn: false });
    }
  }, [isScreenSharing, isVideoOn, replaceOutgoingVideoTrack, syncMediaState]);

  const stopScreenShare = useCallback(async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setScreenStream(null);
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    await replaceOutgoingVideoTrack(camTrack, localStreamRef.current);
    syncMediaState({ isScreenSharing: false });
  }, [replaceOutgoingVideoTrack, syncMediaState]);

  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharing) {
      await stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Screen sharing is not supported in this browser');
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = display.getVideoTracks()[0];
      if (!track) return;
      track.onended = () => {
        void stopScreenShare();
      };
      screenStreamRef.current = display;
      setScreenStream(display);
      await replaceOutgoingVideoTrack(track, display);
      syncMediaState({ isScreenSharing: true });
    } catch {
      // User cancelled screen picker
    }
  }, [isScreenSharing, replaceOutgoingVideoTrack, stopScreenShare, syncMediaState]);

  const leaveHuddle = useCallback(() => {
    leaveStore();
  }, [leaveStore]);

  return {
    localStream,
    screenStream,
    remoteStreams,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    leaveHuddle,
  };
}
