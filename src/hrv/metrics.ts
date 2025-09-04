// HRV metrics: basic artifact correction, time-domain & frequency-domain (Welch PSD)
import { welchPSD } from './fft';

export type HRVMetrics = {
  n: number;
  meanRR: number;  // ms
  meanHR: number;  // bpm
  sdnn: number;    // ms
  rmssd: number;   // ms
  pnn50: number;   // %
  lf: number;      // ms^2
  hf: number;      // ms^2
  lfHf: number;    // ratio
  pnsIndex: number;
  snsIndex: number;
};

export function computeMetrics(rrRawMs: number[]): HRVMetrics {
  if (!rrRawMs || rrRawMs.length < 3) {
    return {
      n: rrRawMs.length,
      meanRR: NaN,
      meanHR: NaN,
      sdnn: NaN,
      rmssd: NaN,
      pnn50: NaN,
      lf: NaN,
      hf: NaN,
      lfHf: NaN,
      pnsIndex: NaN,
      snsIndex: NaN
    };
  }

  // 1) Light artifact correction
  const rr = correctArtifacts(rrRawMs);
  const n = rr.length;

  // 2) Time-domain
  const meanRR = avg(rr);
  const meanHR = 60000 / meanRR;
  const sdnn = std(rr);
  const d = diff1(rr);
  const rmssd = Math.sqrt(avg(d.map(x => x * x)));
  const pnn50 = 100 * (d.filter(x => Math.abs(x) > 50).length / Math.max(1, d.length));

  // 3) Frequency-domain (Welch on evenly resampled tachogram)
  const fs = 4; // Hz
  const { evenRR } = resampleEven(rr, fs);
  const { freq, psd } = welchPSD(evenRR, fs);

  const lf = integrateBand(freq, psd, 0.04, 0.15);
  const hf = integrateBand(freq, psd, 0.15, 0.40);
  const lfHf = hf > 0 ? lf / hf : Infinity;

  // Simple proxies (not medical indices)
  const pnsIndex = Math.log(hf + 1);
  const snsIndex = Math.log((lfHf || 1) + 1);

  return { n, meanRR, meanHR, sdnn, rmssd, pnn50, lf, hf, lfHf, pnsIndex, snsIndex };
}

/** Basic artifact correction: absolute clamp + 20% local-median rule */
export function correctArtifacts(rrMs: number[]): number[] {
  const minRR = 300, maxRR = 2000;
  const out = rrMs.map(v => clamp(v, minRR, maxRR));
  const W = 5, thr = 0.2; // 20%
  for (let i = 0; i < out.length; i++) {
    const s = Math.max(0, i - W);
    const e = Math.min(out.length, i + W + 1);
    const med = median(out.slice(s, e));
    if (med > 0 && Math.abs(out[i] - med) / med > thr) {
      if (i > 0 && i < out.length - 1) out[i] = 0.5 * (out[i - 1] + out[i + 1]);
      else out[i] = med;
    }
  }
  return out;
}

/** Even resampling (tachogram) for PSD */
export function resampleEven(rrMs: number[], fs = 4) {
  // cumulative time in seconds
  const t: number[] = [0];
  for (let i = 1; i < rrMs.length; i++) t[i] = t[i - 1] + rrMs[i - 1] / 1000;
  const rr = rrMs.slice();

  const tEnd = t[t.length - 1];
  const dt = 1 / fs;
  const evenTs: number[] = [];
  for (let x = 0; x <= tEnd; x += dt) evenTs.push(x);

  const evenRR = interp1(t, rr, evenTs);
  // detrend by removing mean
  const m = avg(evenRR);
  for (let i = 0; i < evenRR.length; i++) evenRR[i] -= m;

  return { evenTs, evenRR };
}

function integrateBand(freq: number[], psd: number[], lo: number, hi: number) {
  let sum = 0;
  for (let i = 1; i < freq.length; i++) {
    const f0 = freq[i - 1], f1 = freq[i];
    if (f1 < lo || f0 > hi) continue;
    const p0 = psd[i - 1], p1 = psd[i];
    const a = Math.max(f0, lo), b = Math.min(f1, hi);
    const frac = (b - a) / (f1 - f0);
    sum += 0.5 * (p0 + p1) * (f1 - f0) * frac;
  }
  return Math.max(0, sum);
}

// --- helpers ---
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
const std = (a: number[]) => { const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) ** 2))); };
const diff1 = (a: number[]) => a.slice(1).map((v, i) => v - a[i]);
const median = (arr: number[]) => { const b = arr.slice().sort((x, y) => x - y); const n = b.length; return n % 2 ? b[(n - 1) / 2] : 0.5 * (b[n / 2 - 1] + b[n / 2]); };

function interp1(x: number[], y: number[], xi: number[]) {
  const yi: number[] = new Array(xi.length).fill(y[0]);
  let j = 0;
  for (let i = 0; i < xi.length; i++) {
    const xp = xi[i];
    while (j < x.length - 2 && x[j + 1] < xp) j++;
    const x0 = x[j], x1 = x[j + 1];
    const y0 = y[j], y1 = y[j + 1];
    const t = (xp - x0) / Math.max(1e-9, (x1 - x0));
    yi[i] = y0 + t * (y1 - y0);
  }
  return yi;
}