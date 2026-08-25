import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ConnectionStatus,
  StreamMode,
  TelemetryHistory,
  TelemetryPayload,
} from '../types/telemetry';
import { generateMockTelemetrySnapshot } from '../utils/mockGenerator';
import { appendRingBuffer } from '../utils/ringBuffer';

const MAX_HISTORY_POINTS = 60;
const TICK_MS = 1000;
const RECONNECT_MS = 3000;
const DAEMON_URL = 'http://localhost:7788/api/telemetry';

/** True when running on the user's machine (not Vercel / remote). */
const IS_LOCAL =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

function makeInitialHistory(p: TelemetryPayload): TelemetryHistory {
  const now = Date.now();
  return {
    cpu: new Array(MAX_HISTORY_POINTS).fill(p.cpu.total_used_percent),
    gpu: new Array(MAX_HISTORY_POINTS).fill(p.gpu.utilization_percent),
    memory: new Array(MAX_HISTORY_POINTS).fill(p.memory.used_percent),
    battery: new Array(MAX_HISTORY_POINTS).fill(p.battery.percentage),
    networkRx: new Array(MAX_HISTORY_POINTS).fill(p.network.rx_kb_sec),
    networkTx: new Array(MAX_HISTORY_POINTS).fill(p.network.tx_kb_sec),
    timestamps: Array.from(
      { length: MAX_HISTORY_POINTS },
      (_, i) => now - (MAX_HISTORY_POINTS - i) * TICK_MS,
    ),
  };
}

const SEED = generateMockTelemetrySnapshot(false);

export function useTelemetryStream(initialMode: StreamMode = 'live') {
  const [mode, setMode] = useState<StreamMode>(initialMode);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [data, setData] = useState<TelemetryPayload>(SEED);
  const [error, setError] = useState<string | null>(null);
  const [daemonOffline, setDaemonOffline] = useState(false);
  const [history, setHistory] = useState<TelemetryHistory>(() => makeInitialHistory(SEED));

  const tickRef = useRef<number | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const liveRef = useRef(false);

  const ingestPayload = useCallback((payload: TelemetryPayload) => {
    setData(payload);
    setHistory((prev) => ({
      cpu: appendRingBuffer(prev.cpu, payload.cpu.total_used_percent, MAX_HISTORY_POINTS),
      gpu: appendRingBuffer(prev.gpu, payload.gpu.utilization_percent, MAX_HISTORY_POINTS),
      memory: appendRingBuffer(prev.memory, payload.memory.used_percent, MAX_HISTORY_POINTS),
      battery: appendRingBuffer(prev.battery, payload.battery.percentage, MAX_HISTORY_POINTS),
      networkRx: appendRingBuffer(prev.networkRx, payload.network.rx_kb_sec, MAX_HISTORY_POINTS),
      networkTx: appendRingBuffer(prev.networkTx, payload.network.tx_kb_sec, MAX_HISTORY_POINTS),
      timestamps: appendRingBuffer(prev.timestamps, Date.now(), MAX_HISTORY_POINTS),
    }));
  }, []);

  const startSimTick = useCallback(
    (stress: boolean) => {
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
      if (!liveRef.current) ingestPayload(generateMockTelemetrySnapshot(stress));
      tickRef.current = window.setInterval(() => {
        if (!liveRef.current) ingestPayload(generateMockTelemetrySnapshot(stress));
      }, TICK_MS);
    },
    [ingestPayload],
  );

  const stopSimTick = useCallback(() => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const connectSSE = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    if (reconnectRef.current !== null) {
      window.clearInterval(reconnectRef.current);
      reconnectRef.current = null;
    }

    const tryOpen = () => {
      if (esRef.current) return;
      try {
        const es = new EventSource(DAEMON_URL);
        esRef.current = es;

        es.onopen = () => {
          liveRef.current = true;
          setStatus('connected');
          setDaemonOffline(false);
          setError(null);
        };

        es.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(evt.data) as TelemetryPayload;
            liveRef.current = true;
            ingestPayload(parsed);
          } catch (err) {
            console.error('[telemetry] SSE parse error:', err);
          }
        };

        es.onerror = () => {
          es.close();
          esRef.current = null;
          liveRef.current = false;
          setStatus('demo');
          setDaemonOffline(true);
          setError(null);
        };
      } catch {
        liveRef.current = false;
        setStatus('demo');
        setDaemonOffline(true);
      }
    };

    tryOpen();
    reconnectRef.current = window.setInterval(() => {
      if (!liveRef.current) tryOpen();
    }, RECONNECT_MS);
  }, [ingestPayload]);

  useEffect(() => {
    stopSimTick();
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    if (reconnectRef.current !== null) {
      window.clearInterval(reconnectRef.current);
      reconnectRef.current = null;
    }
    liveRef.current = false;

    const stress = mode === 'demo_stress';

    if (mode === 'live') {
      if (IS_LOCAL) {
        startSimTick(false);
        connectSSE();
        setStatus('connecting');
      } else {
        setStatus('demo');
        setDaemonOffline(false);
        setError(null);
        startSimTick(false);
      }
    } else {
      setStatus('demo');
      setDaemonOffline(false);
      setError(null);
      startSimTick(stress);
    }

    return () => {
      stopSimTick();
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      if (reconnectRef.current !== null) {
        window.clearInterval(reconnectRef.current);
        reconnectRef.current = null;
      }
    };
  }, [mode, connectSSE, startSimTick, stopSimTick]);

  const retryConnection = useCallback(() => {
    liveRef.current = false;
    setDaemonOffline(false);
    connectSSE();
  }, [connectSSE]);

  return { mode, setMode, status, data, history, error, daemonOffline, retryConnection };
}
