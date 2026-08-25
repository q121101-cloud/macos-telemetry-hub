import { generateMockTelemetrySnapshot } from '../web/src/utils/mockGenerator.ts';
import { appendRingBuffer } from '../web/src/utils/ringBuffer.ts';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, details?: any) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${testName}`);
    if (details) {
      console.error(`    Details:`, details);
    }
  }
}

// Mock EventSource Implementation for testing state machine
class MockEventSource {
  public url: string;
  public onopen: (() => void) | null = null;
  public onmessage: ((event: { data: string }) => void) | null = null;
  public onerror: (() => void) | null = null;
  public closed = false;

  constructor(url: string) {
    this.url = url;
  }

  public close() {
    this.closed = true;
  }

  public triggerOpen() {
    if (this.onopen && !this.closed) this.onopen();
  }

  public triggerMessage(data: string) {
    if (this.onmessage && !this.closed) this.onmessage({ data });
  }

  public triggerError() {
    if (this.onerror && !this.closed) this.onerror();
  }
}

// Simulate useTelemetryStream logic in a testable harness
class TelemetryStreamSimulator {
  public mode: string;
  public status: 'connecting' | 'connected' | 'reconnecting' | 'demo';
  public data: any;
  public history: {
    cpu: number[];
    gpu: number[];
    memory: number[];
    battery: number[];
    networkRx: number[];
    networkTx: number[];
    timestamps: number[];
  };
  public error: string | null = null;
  public retryCount = 0;
  public eventSource: MockEventSource | null = null;
  public retryDelayScheduled: number | null = null;
  public demoIntervalRunning = false;
  public hostname: string;

  constructor(initialMode = 'live', hostname = 'localhost') {
    this.mode = initialMode;
    this.hostname = hostname;
    this.status = 'connecting';
    this.data = generateMockTelemetrySnapshot(false);
    const now = Date.now();
    this.history = {
      cpu: new Array(60).fill(this.data.cpu.total_used_percent),
      gpu: new Array(60).fill(this.data.gpu.utilization_percent),
      memory: new Array(60).fill(this.data.memory.used_percent),
      battery: new Array(60).fill(this.data.battery.percentage),
      networkRx: new Array(60).fill(this.data.network.rx_kb_sec),
      networkTx: new Array(60).fill(this.data.network.tx_kb_sec),
      timestamps: Array.from({ length: 60 }, (_, i) => now - (60 - i) * 1000),
    };

    this.initMode(initialMode);
  }

  public ingestPayload(payload: any) {
    this.data = payload;
    this.history = {
      cpu: appendRingBuffer(this.history.cpu, payload.cpu.total_used_percent, 60),
      gpu: appendRingBuffer(this.history.gpu, payload.gpu.utilization_percent, 60),
      memory: appendRingBuffer(this.history.memory, payload.memory.used_percent, 60),
      battery: appendRingBuffer(this.history.battery, payload.battery.percentage, 60),
      networkRx: appendRingBuffer(this.history.networkRx, payload.network.rx_kb_sec, 60),
      networkTx: appendRingBuffer(this.history.networkTx, payload.network.tx_kb_sec, 60),
      timestamps: appendRingBuffer(this.history.timestamps, Date.now(), 60),
    };
  }

  public connectSSE() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.retryDelayScheduled = null;
    this.status = this.retryCount > 0 ? 'reconnecting' : 'connecting';
    this.error = null;

    const sseUrl = (this.hostname === 'localhost' || this.hostname === '127.0.0.1')
      ? 'http://localhost:7788/api/telemetry'
      : '/api/telemetry';

    const es = new MockEventSource(sseUrl);
    this.eventSource = es;

    es.onopen = () => {
      this.status = 'connected';
      this.retryCount = 0;
      this.error = null;
    };

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        this.ingestPayload(parsed);
      } catch (err) {
        console.error('Failed to parse SSE payload:', err);
      }
    };

    es.onerror = () => {
      es.close();
      this.eventSource = null;
      this.retryCount += 1;

      if (this.retryCount >= 3) {
        this.status = 'demo';
        this.error = 'Live daemon offline on localhost:7788. Operating in Simulated Demo Mode.';
      } else {
        this.status = 'reconnecting';
        const delay = Math.min(1000 * (2 ** this.retryCount), 10000);
        this.retryDelayScheduled = delay;
      }
    };
  }

  public setMode(newMode: string) {
    this.mode = newMode;
    this.initMode(newMode);
  }

  public initMode(mode: string) {
    this.demoIntervalRunning = false;
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.retryDelayScheduled = null;

    if (mode === 'live') {
      this.retryCount = 0;
      this.connectSSE();
    } else if (mode === 'demo_nominal' || mode === 'demo_stress' || mode === 'supabase') {
      this.status = 'demo';
      this.error = null;
      const isStress = mode === 'demo_stress';
      this.ingestPayload(generateMockTelemetrySnapshot(isStress));
      this.demoIntervalRunning = true;
    }
  }

  public retryConnection() {
    this.setMode('live');
    this.retryCount = 0;
    this.connectSSE();
  }
}

console.log(`\n==================================================`);
console.log(`=== Stress-Testing Real-Time Stream SSE Hook Simulator`);
console.log(`==================================================`);

// Test 1: URL Resolution
const localSim = new TelemetryStreamSimulator('live', 'localhost');
assert(localSim.eventSource?.url === 'http://localhost:7788/api/telemetry', 'Localhost uses http://localhost:7788/api/telemetry');

const remoteSim = new TelemetryStreamSimulator('live', 'telemetry.vercel.app');
assert(remoteSim.eventSource?.url === '/api/telemetry', 'Remote domain uses relative /api/telemetry');

// Test 2: Connection Lifecycle (Connecting -> Connected)
assert(localSim.status === 'connecting', 'Initial status is connecting');
localSim.eventSource?.triggerOpen();
assert(localSim.status === 'connected', 'Status becomes connected on open');
assert(localSim.retryCount === 0, 'Retry count is 0');
assert(localSim.error === null, 'Error is null');

// Test 3: Payload Ingestion & Ring Buffer Updates
const customPayload = generateMockTelemetrySnapshot(false);
customPayload.cpu.total_used_percent = 42.5;
customPayload.gpu.utilization_percent = 33.3;
localSim.eventSource?.triggerMessage(JSON.stringify(customPayload));

assert(localSim.data.cpu.total_used_percent === 42.5, 'CPU load updated to 42.5%');
assert(localSim.data.gpu.utilization_percent === 33.3, 'GPU load updated to 33.3%');
assert(localSim.history.cpu[59] === 42.5, 'History ring buffer last point matches latest CPU metric');
assert(localSim.history.gpu[59] === 33.3, 'History ring buffer last point matches latest GPU metric');

// Test 4: Malformed Payload Resilience
const prevCpu = localSim.data.cpu.total_used_percent;
localSim.eventSource?.triggerMessage('MALFORMED_JSON_STRING');
assert(localSim.data.cpu.total_used_percent === prevCpu, 'Malformed SSE payload does not crash and preserves prior state');

// Test 5: Outage & Exponential Backoff State Machine
// 1st Outage
localSim.eventSource?.triggerError();
assert(localSim.status === 'reconnecting', '1st outage sets status to reconnecting');
assert(localSim.retryCount === 1, '1st outage increments retryCount to 1');
assert(localSim.retryDelayScheduled === 2000, '1st outage schedules retry at 2000ms (2s)');
assert(localSim.eventSource === null, 'EventSource instance closed and cleaned up');

// 2nd Attempt
localSim.connectSSE();
assert(localSim.status === 'reconnecting', '2nd connection attempt shows reconnecting');
localSim.eventSource?.triggerError();
assert(localSim.retryCount === 2, '2nd outage increments retryCount to 2');
assert(localSim.retryDelayScheduled === 4000, '2nd outage schedules retry at 4000ms (4s)');

// 3rd Attempt (Outage threshold exceeded -> Fallback to Simulated Demo)
localSim.connectSSE();
localSim.eventSource?.triggerError();
assert(localSim.retryCount === 3, '3rd outage increments retryCount to 3');
assert(localSim.status === 'demo', '3rd outage triggers automatic fallback to demo status');
assert(localSim.error?.includes('Live daemon offline on localhost:7788'), 'Outage error banner displayed to user');
assert(localSim.retryDelayScheduled === null, 'No further SSE retry timers scheduled');

// Test 6: Mode Toggling
// Switch to demo_stress
localSim.setMode('demo_stress');
assert(localSim.mode === 'demo_stress', 'Mode switched to demo_stress');
assert(localSim.status === 'demo', 'Status is demo');
assert(localSim.demoIntervalRunning === true, 'Demo timer is active');
assert(localSim.data.cpu.total_used_percent > 50, 'Ingested stress telemetry snapshot');

// Switch to demo_nominal
localSim.setMode('demo_nominal');
assert(localSim.mode === 'demo_nominal', 'Mode switched to demo_nominal');
assert(localSim.status === 'demo', 'Status is demo');

// Switch back to live via retryConnection()
localSim.retryConnection();
assert(localSim.mode === 'live', 'retryConnection sets mode to live');
assert(localSim.retryCount === 0, 'retryCount reset to 0');
assert(localSim.status === 'connecting', 'status is connecting');
assert(localSim.eventSource !== null, 'New EventSource instance created');

console.log(`\n==================================================`);
console.log(`=== SIMULATION SUMMARY: ${passedTests} / ${totalTests} PASSED, ${failedTests} FAILED`);
console.log(`==================================================\n`);

if (failedTests > 0) {
  process.exit(1);
}
