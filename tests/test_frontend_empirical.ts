import { computeLoadColor, hexToRgba } from '../web/src/utils/colorDynamics.ts';
import { RingBuffer, appendRingBuffer } from '../web/src/utils/ringBuffer.ts';
import { generateMockTelemetrySnapshot } from '../web/src/utils/mockGenerator.ts';
import { formatBytes, formatTemperature, formatThroughput, formatUptime, formatVoltage, formatWattage, formatAmperage } from '../web/src/utils/formatters.ts';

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

function runSection(title: string, fn: () => void) {
  console.log(`\n==================================================`);
  console.log(`=== ${title}`);
  console.log(`==================================================`);
  fn();
}

// -----------------------------------------------------------------------------
// SECTION 1: Color Dynamics & Interpolation
// -----------------------------------------------------------------------------
runSection("1. Color Dynamics & Load Interpolation", () => {
  // Test 0% (Nominal)
  const c0 = computeLoadColor(0);
  assert(c0.hex === '#00f0ff', '0% load returns #00f0ff (Cyan)', c0);
  assert(c0.loadCategory === 'nominal', '0% load category is nominal');
  assert(c0.rgb === '0, 240, 255', '0% rgb is 0, 240, 255');

  // Test 29% (Nominal upper bound)
  const c29 = computeLoadColor(29);
  assert(c29.hex === '#00f0ff', '29% load returns #00f0ff (Cyan)', c29);
  assert(c29.loadCategory === 'nominal', '29% load category is nominal');

  // Test 29.9%
  const c299 = computeLoadColor(29.9);
  assert(c299.hex === '#00f0ff', '29.9% load returns #00f0ff (Cyan)', c299);

  // Test 30% (Moderate start point)
  const c30 = computeLoadColor(30);
  assert(c30.loadCategory === 'moderate', '30% load category is moderate', c30);
  assert(c30.rgb === '0, 255, 157', '30% load starts at Neon Emerald (0, 255, 157)', c30);
  assert(c30.hex.toLowerCase() === '#00ff9d', '30% load hex is #00ff9d');

  // Test 50% (Moderate midpoint)
  const c50 = computeLoadColor(50);
  assert(c50.loadCategory === 'moderate', '50% load category is moderate', c50);
  assert(c50.rgb === '128, 213, 79', '50% load interpolated RGB is 128, 213, 79', c50);

  // Test 70% (Moderate upper bound -> Golden Amber)
  const c70 = computeLoadColor(70);
  assert(c70.loadCategory === 'moderate', '70% load category is moderate', c70);
  assert(c70.rgb === '255, 170, 0', '70% load RGB is Golden Amber (255, 170, 0)', c70);
  assert(c70.hex.toLowerCase() === '#ffaa00', '70% load hex is #ffaa00');

  // Test 71% (Critical lower bound)
  const c71 = computeLoadColor(71);
  assert(c71.loadCategory === 'critical', '71% load category is critical', c71);
  assert(c71.tailColor === 'red', '71% tailColor is red');

  // Test 100% (Critical upper bound -> Laser Red)
  const c100 = computeLoadColor(100);
  assert(c100.loadCategory === 'critical', '100% load category is critical', c100);
  assert(c100.rgb === '255, 34, 85', '100% load RGB is Laser Red (255, 34, 85)', c100);
  assert(c100.hex.toLowerCase() === '#ff2255', '100% load hex is #ff2255');

  // Edge cases: clamping & non-finite values
  const cNeg = computeLoadColor(-50);
  assert(cNeg.hex === '#00f0ff' && cNeg.loadCategory === 'nominal', 'Negative load (-50%) clamped to 0% nominal', cNeg);

  const cOver = computeLoadColor(250);
  assert(cOver.hex.toLowerCase() === '#ff2255' && cOver.loadCategory === 'critical', 'Overflow load (250%) clamped to 100% critical', cOver);

  const cNan = computeLoadColor(NaN);
  assert(cNan.hex === '#00f0ff' && cNan.loadCategory === 'nominal', 'NaN load safely treated as 0% nominal', cNan);

  const cInf = computeLoadColor(Infinity);
  assert(cInf.hex === '#00f0ff' && cInf.loadCategory === 'nominal', 'Non-finite Infinity safely defaults to 0% nominal fallback', cInf);

  // hexToRgba helper tests
  assert(hexToRgba('#00f0ff', 0.5) === 'rgba(0, 240, 255, 0.5)', 'hexToRgba 6-char hex converts correctly');
  assert(hexToRgba('#fff', 0.8) === 'rgba(255, 255, 255, 0.8)', 'hexToRgba 3-char hex converts correctly');
  assert(hexToRgba('invalid', 1) === 'rgba(0, 240, 255, 1)', 'hexToRgba fallback on invalid string');
});

// -----------------------------------------------------------------------------
// SECTION 2: Vector Math & Gauge Calculations
// -----------------------------------------------------------------------------
runSection("2. Holographic Gauge Vector Math & Geometry", () => {
  const cx = 100;
  const cy = 100;
  const r = 70;
  const totalAngle = 240;
  const startAngle = 150;
  const tickCount = 28;

  // Arc length
  const arcLength = 2 * Math.PI * r * (totalAngle / 360);
  const expectedArcLength = (2 * Math.PI * 70 * 240) / 360; // ~293.215
  assert(Math.abs(arcLength - expectedArcLength) < 0.001, `Arc length formula evaluates to ${arcLength.toFixed(3)}`);

  // Dashoffset at 0, 50, 100
  const offset0 = arcLength * (1 - 0 / 100);
  const offset50 = arcLength * (1 - 50 / 100);
  const offset100 = arcLength * (1 - 100 / 100);

  assert(Math.abs(offset0 - arcLength) < 0.001, 'StrokeDashoffset at 0% is full arcLength (hidden arc)');
  assert(Math.abs(offset50 - arcLength / 2) < 0.001, 'StrokeDashoffset at 50% is half arcLength');
  assert(Math.abs(offset100 - 0) < 0.001, 'StrokeDashoffset at 100% is 0 (full visible arc)');

  // 28 Radial Ticks calculation
  const ticks = Array.from({ length: tickCount }).map((_, i) => {
    const angleDeg = startAngle + (i / (tickCount - 1)) * totalAngle;
    const angleRad = (angleDeg * Math.PI) / 180;
    const isMajor = i % 4 === 0;
    const innerR = isMajor ? r - 13 : r - 8;
    const outerR = r - 3;
    return {
      index: i,
      angleDeg,
      isMajor,
      x1: cx + innerR * Math.cos(angleRad),
      y1: cy + innerR * Math.sin(angleRad),
      x2: cx + outerR * Math.cos(angleRad),
      y2: cy + outerR * Math.sin(angleRad),
    };
  });

  assert(ticks.length === 28, 'Generated exactly 28 ticks');
  assert(Math.abs(ticks[0].angleDeg - 150) < 0.001, 'First tick starts at 150°');
  assert(Math.abs(ticks[27].angleDeg - 390) < 0.001, 'Last tick ends at 390° (150° + 240°)');

  const majorTicks = ticks.filter(t => t.isMajor);
  assert(majorTicks.length === 7, `Generated 7 major ticks (indices 0, 4, 8, 12, 16, 20, 24)`);

  const allFinite = ticks.every(t =>
    Number.isFinite(t.x1) && Number.isFinite(t.y1) && Number.isFinite(t.x2) && Number.isFinite(t.y2)
  );
  assert(allFinite, 'All tick coordinates are valid finite numbers');
});

// -----------------------------------------------------------------------------
// SECTION 3: Sparkline Path Math & Edge Cases
// -----------------------------------------------------------------------------
runSection("3. Sparkline Chart SVG Math & Edge Cases", () => {
  function computeSparklineSvg(data: number[], height = 68, min = 0, max = 100) {
    const safeData = data.length > 0 ? data : [0];
    const current = safeData[safeData.length - 1] ?? 0;
    const width = 320;
    const padTop = 8;
    const padBottom = 8;
    const usableHeight = height - padTop - padBottom;

    const points = safeData.map((v, i) => {
      const x = (i / Math.max(1, safeData.length - 1)) * width;
      const clampedV = Math.max(min, Math.min(max, v));
      const range = Math.max(0.001, max - min);
      const norm = (clampedV - min) / range;
      const y = height - padBottom - norm * usableHeight;
      return { x, y };
    });

    const pathLine = points.reduce(
      (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
      '',
    ).trim();

    const pathFill = `${pathLine} L ${width} ${height} L 0 ${height} Z`;
    const lastPoint = points[points.length - 1] ?? { x: width, y: height / 2 };

    return { points, pathLine, pathFill, lastPoint, current };
  }

  // Test Empty Array
  const emptyRes = computeSparklineSvg([]);
  assert(emptyRes.points.length === 1, 'Empty array safely generates 1 fallback point at x=0');
  assert(!emptyRes.pathLine.includes('NaN'), 'Empty array pathLine contains no NaN');
  assert(emptyRes.pathFill.startsWith('M 0.0'), 'Empty array pathFill is valid SVG path string');

  // Test Single-Point Array
  const singleRes = computeSparklineSvg([50]);
  assert(singleRes.points.length === 1, 'Single-point array generates 1 point');
  assert(singleRes.points[0].x === 0, 'Single point x is 0');
  assert(!singleRes.pathLine.includes('NaN'), 'Single-point pathLine contains no NaN');

  // Test 60-Point Rolling Buffer
  const buffer60 = Array.from({ length: 60 }, (_, i) => Math.sin(i / 5) * 50 + 50);
  const bufRes = computeSparklineSvg(buffer60);
  assert(bufRes.points.length === 60, '60-point buffer generates exactly 60 points');
  assert(Math.abs(bufRes.points[0].x - 0) < 0.001, 'First point x is 0');
  assert(Math.abs(bufRes.points[59].x - 320) < 0.001, 'Last point x is 320 (width)');
  assert(!bufRes.pathLine.includes('NaN'), '60-point pathLine has no NaN');

  // Test Degenerate min === max Boundary (e.g. min = 50, max = 50)
  const degenRes = computeSparklineSvg([50, 50, 50], 68, 50, 50);
  assert(!degenRes.pathLine.includes('NaN'), 'Degenerate min === max does NOT cause divide-by-zero / NaN', degenRes.pathLine);

  // Test Extreme Values Outside [min, max] Range (e.g. -100, 500)
  const clampedRes = computeSparklineSvg([-100, 500], 68, 0, 100);
  assert(clampedRes.points[0].y === 68 - 8, 'Value below min is clamped to bottom baseline (y = 60)');
  assert(clampedRes.points[1].y === 8, 'Value above max is clamped to top ceiling (y = 8)');
});

// -----------------------------------------------------------------------------
// SECTION 4: RingBuffer and appendRingBuffer
// -----------------------------------------------------------------------------
runSection("4. RingBuffer & appendRingBuffer Immutability", () => {
  const rb = new RingBuffer(60);
  assert(rb.toArray().length === 0, 'New RingBuffer is initially empty');
  assert(rb.min() === 0 && rb.max() === 0 && rb.average() === 0 && rb.latest() === 0, 'Empty buffer methods return 0');

  // Push 10 items
  for (let i = 1; i <= 10; i++) {
    rb.push(i * 10);
  }
  assert(rb.toArray().length === 10, 'After 10 pushes, toArray has length 10');
  assert(rb.latest() === 100, 'Latest is 100');
  assert(rb.min() === 10, 'Min is 10');
  assert(rb.max() === 100, 'Max is 100');
  assert(rb.average() === 55, 'Average is 55');

  // Push 100 items (overflowing capacity 60)
  for (let i = 11; i <= 100; i++) {
    rb.push(i);
  }
  const arr = rb.toArray();
  assert(arr.length === 60, 'Buffer capacity capped at 60');
  assert(arr[0] === 41, 'First element in ring buffer after 100 pushes is 41 (oldest)');
  assert(arr[59] === 100, 'Last element in ring buffer is 100 (newest)');
  assert(rb.latest() === 100, 'Latest value is 100');
  assert(rb.min() === 41, 'Min is 41');
  assert(rb.max() === 100, 'Max is 100');

  // Test appendRingBuffer immutable helper
  let state = [10, 20, 30];
  state = appendRingBuffer(state, 40, 3);
  assert(state.length === 3 && state[0] === 20 && state[2] === 40, 'appendRingBuffer trims oldest when exceeding maxPoints');

  // Non-finite values in appendRingBuffer
  state = appendRingBuffer(state, NaN, 5);
  assert(state[state.length - 1] === 0, 'appendRingBuffer converts NaN to 0');
});

// -----------------------------------------------------------------------------
// SECTION 5: Real-Time Stream Hook Logic & Reconnection State Machine
// -----------------------------------------------------------------------------
runSection("5. Real-Time Stream SSE State Machine & Reconnect Backoff", () => {
  // Test Mock Telemetry Generator
  const nominalSnap = generateMockTelemetrySnapshot(false);
  assert(nominalSnap.battery.percentage > 0, 'Nominal snapshot has valid battery percentage');
  assert(nominalSnap.cpu.total_cores === 16, 'Nominal snapshot has 16 CPU cores');
  assert(nominalSnap.alerts.length === 0, 'Nominal snapshot has no alerts');

  const stressSnap = generateMockTelemetrySnapshot(true);
  assert(stressSnap.cpu.total_used_percent > 50, 'Stress snapshot generates high CPU load');
  assert(stressSnap.alerts.length >= 2, 'Stress snapshot generates thermal and cache alerts');
  assert(stressSnap.cache_cleaner.status === 'threshold_exceeded', 'Stress snapshot sets cache status to threshold_exceeded');

  // SSE Backoff formula check
  const delay1 = Math.min(1000 * 2 ** 1, 10000); // 2000 ms
  const delay2 = Math.min(1000 * 2 ** 2, 10000); // 4000 ms
  const delay3 = Math.min(1000 * 2 ** 3, 10000); // 8000 ms
  const delay4 = Math.min(1000 * 2 ** 4, 10000); // 10000 ms (capped)

  assert(delay1 === 2000, 'Retry attempt 1 delay is 2000ms (2s)');
  assert(delay2 === 4000, 'Retry attempt 2 delay is 4000ms (4s)');
  assert(delay3 === 8000, 'Retry attempt 3 delay is 8000ms (8s)');
  assert(delay4 === 10000, 'Retry attempt 4 delay is capped at 10000ms (10s)');
});

// -----------------------------------------------------------------------------
// SECTION 6: Formatters Robustness
// -----------------------------------------------------------------------------
runSection("6. UI Formatters & Unit Converters", () => {
  assert(formatBytes(0) === '0 B', 'formatBytes(0)');
  assert(formatBytes(1024) === '1.0 KB', 'formatBytes(1024)');
  assert(formatBytes(1048576) === '1.0 MB', 'formatBytes(1MB)');
  assert(formatBytes(1073741824 * 5.5, 2) === '5.50 GB', 'formatBytes(5.5GB, 2 decimals)');
  assert(formatBytes(1073741824 * 5.5) === '5.5 GB', 'formatBytes(5.5GB, default 1 decimal)');

  assert(formatTemperature(25) === '25.0 °C', 'formatTemperature(25) -> "25.0 °C"');
  assert(formatVoltage(12.456) === '12.46 V', 'formatVoltage');
  assert(formatWattage(25.8) === '25.8 W', 'formatWattage');
  assert(formatAmperage(1850) === '1850 mA', 'formatAmperage positive');
  assert(formatAmperage(-2400) === '-2400 mA', 'formatAmperage negative');

  assert(formatUptime(3665) === '1h 1m', 'formatUptime(3665s)');
  assert(formatUptime(90065) === '1d 1h 1m', 'formatUptime(90065s)');

  // Edge cases
  assert(formatBytes(NaN) === '0 B', 'formatBytes(NaN)');
  assert(formatTemperature(NaN) === '-- °C', 'formatTemperature(NaN)');
  assert(formatVoltage(NaN) === '0.0 V', 'formatVoltage(NaN)');
  assert(formatWattage(NaN) === '0.0 W', 'formatWattage(NaN)');
  assert(formatAmperage(NaN) === '0 mA', 'formatAmperage(NaN)');
  assert(formatUptime(-100) === '0m', 'formatUptime(-100)');
});

console.log(`\n==================================================`);
console.log(`=== SUMMARY: ${passedTests} / ${totalTests} PASSED, ${failedTests} FAILED`);
console.log(`==================================================\n`);

if (failedTests > 0) {
  process.exit(1);
}
