import React from 'react';

/** ---- utilities (ticks, scales) ---- */
function niceTicks(min: number, max: number, count = 5) {
  if (!isFinite(min) || !isFinite(max) || min === max) {
    return Array.from({ length: count }, (_, i) => i);
  }
  const span = Math.abs(max - min);
  const stepRaw = span / Math.max(1, count - 1);
  const pow10 = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const steps = [1, 2, 2.5, 5, 10].map(s => s * pow10);
  const step = steps.reduce((best, s) =>
    Math.abs(s - stepRaw) < Math.abs(best - stepRaw) ? s : best, steps[0]);
  const start = Math.ceil(min / step) * step;
  const end = Math.floor(max / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + 1e-9; v += step) out.push(+v.toFixed(8));
  return out.length ? out : [min, max];
}

type AxisOpts = {
  xLabel?: string;
  yLabel?: string;
  yTicks?: number[];
  margin?: { top: number; right: number; bottom: number; left: number };
};

/** ---- LINE CHART (Live HR) ---- */
type LineChartProps = {
  data: number[];
  maxPoints?: number;
  height?: number;
  min?: number;
  max?: number;
  xLabel?: string; // default: "samples"
  yLabel?: string; // default: "HR (bpm)"
};

export function LineChart({
  data,
  maxPoints = 300,
  height = 150,
  min,
  max,
  xLabel = 'samples',
  yLabel = 'HR (bpm)',
}: LineChartProps) {
  if (!data.length) return <svg height={height} width="100%" />;
  const d = data.slice(-maxPoints);

  const w = 600;
  const m = { top: 10, right: 10, bottom: 24, left: 40 };
  const iw = w - m.left - m.right;
  const ih = height - m.top - m.bottom;

  const ymin = min ?? Math.min(...d);
  const ymax = max ?? Math.max(...d);
  const yTicks = niceTicks(ymin, ymax, 5);

  const xScale = (i: number) => m.left + (i / Math.max(1, d.length - 1)) * iw;
  const yScale = (v: number) =>
    m.top + ih - ((v - ymin) / Math.max(1e-9, ymax - ymin)) * ih;

  const path = d.map((v, i) => `${i ? 'L' : 'M'}${xScale(i)},${yScale(v)}`).join(' ');

  return (
    <svg height={height} width="100%" viewBox={`0 0 ${w} ${height}`}>
      {/* grid + y ticks */}
      {yTicks.map((t, i) => (
        <g key={i}>
          <line x1={m.left} x2={m.left + iw} y1={yScale(t)} y2={yScale(t)} stroke="#e9e9ef" />
          <text x={m.left - 6} y={yScale(t) + 3} fontSize="10" fill="#666" textAnchor="end">
            {t.toFixed(0)}
          </text>
        </g>
      ))}
      {/* axes labels */}
      <text x={m.left - 30} y={m.top + 10} fontSize="10" fill="#666" transform={`rotate(-90 ${m.left - 30},${m.top + 10})`}>
        {yLabel}
      </text>
      <text x={m.left + iw} y={m.top + ih + 18} fontSize="10" fill="#666" textAnchor="end">
        {xLabel}
      </text>

      {/* series */}
      <path d={path} stroke="#5b7cfa" fill="none" strokeWidth="2" />
    </svg>
  );
}

/** ---- TACHOGRAM (RR over time) ---- */
type TachogramProps = {
  rr: number[];            // RR intervals in ms
  height?: number;
  xLabel?: string;         // default: "time (s)"
  yLabel?: string;         // default: "RR (ms)"
};

export function TachogramChart({
  rr,
  height = 150,
  xLabel = 'time (s)',
  yLabel = 'RR (ms)',
}: TachogramProps) {
  if (!rr.length) return <svg height={height} width="100%" />;

  // Build actual time axis (seconds) from RR
  const t: number[] = [0];
  for (let i = 1; i < rr.length; i++) t[i] = t[i - 1] + rr[i - 1] / 1000;
  const tEnd = t[t.length - 1] || 1;

  const w = 600;
  const m = { top: 10, right: 10, bottom: 24, left: 44 };
  const iw = w - m.left - m.right;
  const ih = height - m.top - m.bottom;

  const ymin = Math.min(...rr);
  const ymax = Math.max(...rr);
  const yTicks = niceTicks(ymin, ymax, 5);

  // X ticks at ~5 positions
  const xTicksSec = niceTicks(0, tEnd, 5);

  const xScale = (sec: number) => m.left + (sec / tEnd) * iw;
  const yScale = (v: number) =>
    m.top + ih - ((v - ymin) / Math.max(1e-9, ymax - ymin)) * ih;

  const path = rr
    .map((v, i) => `${i ? 'L' : 'M'}${xScale(t[i])},${yScale(v)}`)
    .join(' ');

  return (
    <svg height={height} width="100%" viewBox={`0 0 ${w} ${height}`}>
      {/* X grid + ticks */}
      {xTicksSec.map((sec, i) => (
        <g key={`x-${i}`}>
          <line x1={xScale(sec)} x2={xScale(sec)} y1={m.top} y2={m.top + ih} stroke="#f0f0f3" />
          <text x={xScale(sec)} y={m.top + ih + 12} fontSize="10" fill="#666" textAnchor="middle">
            {sec.toFixed(0)}
          </text>
        </g>
      ))}
      {/* Y grid + ticks */}
      {yTicks.map((tck, i) => (
        <g key={`y-${i}`}>
          <line x1={m.left} x2={m.left + iw} y1={yScale(tck)} y2={yScale(tck)} stroke="#e9e9ef" />
          <text x={m.left - 6} y={yScale(tck) + 3} fontSize="10" fill="#666" textAnchor="end">
            {tck.toFixed(0)}
          </text>
        </g>
      ))}
      {/* axis labels */}
      <text x={m.left + iw} y={m.top + ih + 18} fontSize="10" fill="#666" textAnchor="end">
        {xLabel}
      </text>
      <text x={m.left - 32} y={m.top + 10} fontSize="10" fill="#666" transform={`rotate(-90 ${m.left - 32},${m.top + 10})`}>
        {yLabel}
      </text>

      {/* series */}
      <path d={path} stroke="#111" fill="none" strokeWidth="1.5" />
    </svg>
  );
}