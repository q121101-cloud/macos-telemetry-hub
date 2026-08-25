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
const INITIAL_PAYLOAD = generateMockTelemetrySnapshot(false);

export function useTelemetryStream(initialMode: StreamMode = 'live') {
  const [mode, setMode] = useState<StreamMode>(initialMode);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [data, setData] = useState<TelemetryPayload>(INITIAL_PAYLOAD);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<TelemetryHistory>(() => {
    const initCpu = INITIAL_PAYLOAD.cpu.total_used_percent;
    const initGpu = INITIAL_PAYLOAD.gpu.utilization_percent;
    const initMem = INITIAL_PAYLOAD.memory.used_percent;
    const initBat = INITIAL_PAYLOAD.battery.percentage;
    const initRx = INITIAL_PAYLOAD.network.rx_kb_sec;
    const initTx = INITIAL_PAYLOAD.network.tx_kb_sec;
    const now = Date.now();

    return {
      cpu: new Array(MAX_HISTORY_POINTS).fill(initCpu),
      gpu: new Array(MAX_HISTORY_POINTS).fill(initGpu),
      memory: new Array(MAX_HISTORY_POINTS).fill(initMem),
      battery: new Array(MAX_HISTORY_POINTS).fill(initBat),
      networkRx: new Array(MAX_HISTORY_POINTS).fill(initRx),
      networkTx: new Array(MAX_HISTORY_POINTS).fill(initTx),
      timestamps: Array.from(
        { length: MAX_HISTORY_POINTS },
        (_, i) => now - (MAX_HISTORY_POINTS - i) * 1000,
      ),
    };
  });

  const eventSourceRef = useRef<EventSource | null>(null);
  const retryCountRef = useRef<number>(0);
  const retryTimerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);

  // Ingest incoming payload and update state + rolling history buffers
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

  // Live SSE Stream Connector
  const connectSSE = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    setStatus(retryCountRef.current > 0 ? 'reconnecting' : 'connecting');
    setError(null);

    // Support both local proxy and direct daemon port
    const sseUrl =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:7788/api/telemetry'
        : '/api/telemetry';

    try {
      const es = new EventSource(sseUrl);
      eventSourceRef.current = es;

      es.onopen = () => {
        setStatus('connected');
        retryCountRef.current = 0;
        setError(null);
      };

      es.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as TelemetryPayload;
          ingestPayload(parsed);
        } catch (err) {
          console.error('Failed to parse SSE payload:', err);
        }
      };

      es.onerror = () => {
        es.close();
        eventSourceRef.current = null;
        retryCountRef.current += 1;

        if (retryCountRef.current >= 3) {
          // If daemon is not running after 3 tries, switch to demo mode gracefully
          setStatus('demo');
          setError('Live daemon offline on localhost:7788. Operating in Simulated Demo Mode.');
        } else {
          setStatus('reconnecting');
          const delay = Math.min(1000 * 2 ** retryCountRef.current, 10000);
          retryTimerRef.current = window.setTimeout(() => {
            connectSSE();
          }, delay);
        }
      };
    } catch {
      setStatus('demo');
      setError('Unable to initialize EventSource. Operating in Simulated Demo Mode.');
    }
  }, [ingestPayload]);

  // Mode Effect
  useEffect(() => {
    if (demoTimerRef.current) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    if (mode === 'live') {
      retryCountRef.current = 0;
      connectSSE();
    } else if (mode === 'demo_nominal' || mode === 'demo_stress' || mode === 'supabase') {
      setStatus('demo');
      setError(null);
      const isStress = mode === 'demo_stress';

      // Immediate first tick
      ingestPayload(generateMockTelemetrySnapshot(isStress));

      // 1 Hz interval
      demoTimerRef.current = window.setInterval(() => {
        ingestPayload(generateMockTelemetrySnapshot(isStress));
      }, 1000);
    }

    return () => {
      if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
      if (eventSourceRef.current) eventSourceRef.current.close();
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    };
  }, [mode, connectSSE, ingestPayload]);

  const retryConnection = useCallback(() => {
    setMode('live');
    retryCountRef.current = 0;
    connectSSE();
  }, [connectSSE]);

  return {
    mode,
    setMode,
    status,
    data,
    history,
    error,
    retryConnection,
  };
}
