// Minimal baseline storage (localStorage) + a simple readiness score.
// We store a single RMSSD baseline (ms). Readiness is based on ln ratio.

const KEY = 'hrv_baseline_rmssd_ms';

export function loadBaseline(): number | null {
  try {
    const v = localStorage.getItem(KEY);
    if (!v) return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function saveBaseline(rmssdMs: number) {
  if (!Number.isFinite(rmssdMs) || rmssdMs <= 0) return;
  try {
    localStorage.setItem(KEY, String(rmssdMs));
  } catch {}
}

/**
 * Readiness from ln-ratio of current vs baseline RMSSD.
 * score ~50 at parity, +15 per ln unit (clipped 0..100).
 * Zones: Green >=70, Amber 50..69, Red <50.
 */
export function readinessFromLnRMSSD(currentRmssdMs: number, baselineRmssdMs: number | null) {
  if (!baselineRmssdMs || !Number.isFinite(currentRmssdMs) || currentRmssdMs <= 0) return undefined;
  const lnRatio = Math.log(currentRmssdMs / baselineRmssdMs); // >0 better than baseline
  const score = Math.max(0, Math.min(100, Math.round(50 + 15 * (lnRatio / 0.1)))); // scale gently
  const zone = score >= 70 ? 'Green' : score >= 50 ? 'Amber' : 'Red';
  return { score, zone, lnRatio };
}