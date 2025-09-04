import { useMemo, useRef, useState } from 'react';
import { connectPolarH10 } from './ble/polar';
import type { HRPacket } from './ble/polar';
import { computeMetrics } from './hrv/metrics';
import { TachogramChart, LineChart } from './components/LiveCharts';
import { MetricCard } from './components/MetricCard';
import { exportCSV, exportPDF } from './utils/export';
import { loadBaseline, saveBaseline, readinessFromLnRMSSD } from './baseline';
import './styles.css';

export default function App() {
  const [connected, setConnected] = useState(false);
  const [hrNow, setHrNow] = useState<number | undefined>();
  const [rrMs, setRrMs] = useState<number[]>([]);
  const disconnectRef = useRef<null | (() => void)>(null);

  // connect handler
  const onPacket = (p: HRPacket) => {
    setHrNow(p.hr);
    if (p.rrsMs?.length) setRrMs(prev => prev.concat(p.rrsMs).slice(-6000));
  };

  async function handleConnect() {
    try {
      const disconnect = await connectPolarH10(onPacket);
      disconnectRef.current = disconnect;
      setConnected(true);
    } catch (e: any) {
      alert(e.message || String(e));
    }
  }
  function handleDisconnect() {
    disconnectRef.current?.();
    setConnected(false);
  }

  // selectable analysis window
  const [windowSec, setWindowSec] = useState(300); // default 5min
  const lastWindow = useMemo(() => sliceLastSeconds(rrMs, windowSec), [rrMs, windowSec]);

  const metrics = useMemo(
    () => (lastWindow.length > 30 ? computeMetrics(lastWindow) : undefined),
    [lastWindow]
  );

  // baseline + readiness
  const baseline = useMemo(() => loadBaseline(), []);
  const readiness = metrics ? readinessFromLnRMSSD(metrics.rmssd, baseline) : undefined;
  function saveCurrentAsBaseline() {
    if (metrics) {
      saveBaseline(metrics.rmssd);
      alert('Baseline updated');
    }
  }

  // export
  function doExportCSV() {
    const rows = rrMs.map((v, i) => ({ index: i, rr_ms: v }));
    exportCSV(rows);
  }
  async function doExportPDF() {
    if (!metrics) return;
    const summary = {
      Beats: metrics.n,
      'Mean HR (bpm)': metrics.meanHR.toFixed(1),
      'SDNN (ms)': metrics.sdnn.toFixed(1),
      'RMSSD (ms)': metrics.rmssd.toFixed(1),
      'pNN50 (%)': metrics.pnn50.toFixed(1),
      'LF (ms^2)': metrics.lf.toFixed(0),
      'HF (ms^2)': metrics.hf.toFixed(0),
      'LF/HF': metrics.lfHf.toFixed(2),
      'PNS index': metrics.pnsIndex.toFixed(2),
      'SNS index': metrics.snsIndex.toFixed(2),
      'Readiness': readiness?.score ?? '—'
    } as Record<string, any>;
    await exportPDF(summary, rrMs);
  }

  return (
    <div className="wrap">
      <header>
        <h1>HRV Fitness Tracker</h1>
        {!connected ? (
          <button className="primary" onClick={handleConnect}>
            Connect Polar H10
          </button>
        ) : (
          <button onClick={handleDisconnect}>Disconnect</button>
        )}
      </header>

      <section className="cards">
        <MetricCard label="HR" value={hrNow ? `${hrNow} bpm` : '—'} sub="live" />
        <MetricCard label="Beats" value={`${rrMs.length}`} />
        <MetricCard label="Window" value={`${windowSec}s`} />
      </section>

      <section className="panel">
        <h3>Controls</h3>
        <select value={windowSec} onChange={e => setWindowSec(Number(e.target.value))}>
          <option value={60}>1 min</option>
          <option value={120}>2 min</option>
          <option value={300}>5 min</option>
        </select>
        <button onClick={saveCurrentAsBaseline}>Set Baseline</button>
      </section>

      <section className="panel">
        <h3>Live Heart Rate</h3>
        <LineChart
          data={rrMs.slice(-120).map(rr => 60000 / rr)}
          maxPoints={120}
          height={100}
          min={40}
          max={200}
        />
      </section>

      <section className="panel">
  <h3>Tachogram (RR intervals, ms)</h3>
  <TachogramChart rr={lastWindow} height={100} />
</section>

      {metrics && (
        <section className="panel">
          <h3>HRV (time-domain)</h3>
          <div className="grid3">
            <MetricCard label="Mean HR" value={`${metrics.meanHR.toFixed(1)} bpm`} />
            <MetricCard label="SDNN" value={`${metrics.sdnn.toFixed(0)} ms`} />
            <MetricCard label="RMSSD" value={`${metrics.rmssd.toFixed(0)} ms`} />
            <MetricCard label="pNN50" value={`${metrics.pnn50.toFixed(1)} %`} />
            <MetricCard label="PNS index" value={metrics.pnsIndex.toFixed(2)} />
            <MetricCard label="SNS index" value={metrics.snsIndex.toFixed(2)} />
          </div>
        </section>
      )}

      {metrics && (
        <section className="panel">
          <h3>HRV (frequency-domain)</h3>
          <div className="grid3">
            <MetricCard label="LF" value={`${metrics.lf.toFixed(0)} ms²`} />
            <MetricCard label="HF" value={`${metrics.hf.toFixed(0)} ms²`} />
            <MetricCard label="LF/HF" value={`${metrics.lfHf.toFixed(2)}`} />
          </div>
        </section>
      )}

      {readiness && (
        <section className="panel">
          <h3>Readiness</h3>
          <MetricCard label="Score" value={`${readiness.score}`} sub={readiness.zone} />
        </section>
      )}

      <footer>
        <button onClick={doExportCSV}>Export CSV</button>
        <button onClick={doExportPDF} disabled={!metrics}>
          Export PDF
        </button>
      </footer>
    </div>
  );
}

// --- helpers ---
function sliceLastSeconds(rrMs: number[], seconds: number) {
  if (rrMs.length < 2) return rrMs;
  const t: number[] = [0];
  for (let i = 1; i < rrMs.length; i++) t[i] = t[i - 1] + rrMs[i - 1] / 1000;
  const cutoff = t[t.length - 1] - seconds;
  const idx = t.findIndex(x => x >= cutoff);
  return rrMs.slice(idx);
}