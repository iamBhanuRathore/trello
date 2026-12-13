import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clampOfficePoint,
  type OfficeLayoutData,
  type OfficeOccupant,
  type OfficeWaveEvent,
  type OfficeWorkStatus,
} from '@boardly/shared-types';
import { useAuthStore } from '../store/authStore';

const WS_URL = import.meta.env.VITE_API_URL
  ? (import.meta.env.VITE_API_URL as string).replace(/^http/, 'ws')
  : 'ws://localhost:3001/v1';

export type OfficeConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export function useVirtualOffice(initialLayout?: OfficeLayoutData | null) {
  const userId = useAuthStore((s) => s.user?.id);
  const organizationId = useAuthStore((s) => s.user?.organizationId);
  const [layout, setLayout] = useState<OfficeLayoutData | null>(initialLayout ?? null);
  const [occupants, setOccupants] = useState<OfficeOccupant[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<OfficeConnectionStatus>('connecting');
  const [incomingWave, setIncomingWave] = useState<OfficeWaveEvent | null>(null);
  const [deskNotice, setDeskNotice] = useState<string | null>(null);
  const [reconnectTick, setReconnectTick] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const delayRef = useRef(1500);

  useEffect(() => {
    if (initialLayout && !layout) {
      setLayout(initialLayout);
    }
  }, [initialLayout, layout]);

  useEffect(() => {
    if (!userId || !organizationId) return;
    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('boardly_access_token') : null;
    if (!token) return;

    let mounted = true;
    setConnectionStatus((prev) => (prev === 'connected' ? 'reconnecting' : 'connecting'));

    const ws = new WebSocket(`${WS_URL}/realtime/ws?token=${token}`);
    wsRef.current = ws;

    const scheduleReconnect = () => {
      if (!mounted || timerRef.current) return;
      setConnectionStatus('reconnecting');
      const delay = delayRef.current;
      delayRef.current = Math.min(delay * 2, 15000);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (mounted) setReconnectTick((t) => t + 1);
      }, delay);
    };

    ws.onopen = () => {
      if (!mounted) return;
      delayRef.current = 1500;
      setConnectionStatus('connected');
      ws.send(JSON.stringify({ action: 'office:join' }));
    };

    ws.onclose = () => {
      if (wsRef.current === ws) wsRef.current = null;
      scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose handles reconnect cleanly
    };

    ws.onmessage = (event) => {
      if (!mounted) return;
      try {
        const msg = JSON.parse(event.data as string) as { type?: string; payload?: any };
        if (!msg.type || !msg.payload) return;

        if (msg.type === 'office:joined') {
          if (msg.payload.layout) setLayout(msg.payload.layout as OfficeLayoutData);
          if (Array.isArray(msg.payload.occupants)) {
            setOccupants(msg.payload.occupants as OfficeOccupant[]);
          }
        } else if (msg.type === 'office:state') {
          if (
            msg.payload.organizationId === organizationId &&
            Array.isArray(msg.payload.occupants)
          ) {
            setOccupants(msg.payload.occupants as OfficeOccupant[]);
          }
        } else if (msg.type === 'office:layout_updated' && msg.payload.layout) {
          setLayout(msg.payload.layout as OfficeLayoutData);
        } else if (msg.type === 'office:wave') {
          setIncomingWave(msg.payload as OfficeWaveEvent);
        } else if (msg.type === 'office:error' && msg.payload.message) {
          setDeskNotice(String(msg.payload.message));
          setTimeout(() => setDeskNotice(null), 3500);
        }
      } catch {
        // Ignore malformed non-JSON frame
      }
    };

    return () => {
      mounted = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: 'office:leave' }));
      }
      ws.close();
      if (wsRef.current === ws) wsRef.current = null;
    };
  }, [userId, organizationId, reconnectTick]);

  const sendAction = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const moveToPoint = useCallback(
    (x: number, y: number) => {
      const clamped = clampOfficePoint(x, y);
      sendAction({ action: 'office:move', x: clamped.x, y: clamped.y });
    },
    [sendAction]
  );

  const sitAtDesk = useCallback(
    (deskId: string) => {
      sendAction({ action: 'office:sit', deskId });
    },
    [sendAction]
  );

  const updateStatus = useCallback(
    (status: OfficeWorkStatus, customNote?: string) => {
      sendAction({ action: 'office:status', status, customNote });
    },
    [sendAction]
  );

  const sendWave = useCallback(
    (toUserId: string, message?: string) => {
      sendAction({ action: 'office:wave', toUserId, message });
    },
    [sendAction]
  );

  const selfOccupant = occupants.find((o) => o.userId === userId) ?? null;

  return {
    layout,
    setLayout,
    occupants,
    selfOccupant,
    connectionStatus,
    incomingWave,
    dismissWave: () => setIncomingWave(null),
    deskNotice,
    moveToPoint,
    sitAtDesk,
    updateStatus,
    sendWave,
  };
}
