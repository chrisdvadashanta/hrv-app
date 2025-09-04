// Simple Welch PSD using FFT
// Returns frequency bins (Hz) and power spectral density

export function welchPSD(signal: number[], fs: number) {
    if (signal.length < 8) return { freq: [], psd: [] };
  
    const nperseg = 256;
    const step = nperseg / 2;
    const win = hann(nperseg);
  
    const psd: number[] = new Array(nperseg / 2).fill(0);
    let nseg = 0;
  
    for (let start = 0; start + nperseg <= signal.length; start += step) {
      const seg = signal.slice(start, start + nperseg);
      const xw = seg.map((v, i) => v * win[i]);
      const X = fft(xw);
      for (let k = 0; k < nperseg / 2; k++) {
        const re = X[2 * k], im = X[2 * k + 1];
        const p = (re * re + im * im) / (fs * nperseg);
        psd[k] += p;
      }
      nseg++;
    }
  
    if (nseg > 0) {
      for (let k = 0; k < psd.length; k++) psd[k] /= nseg;
    }
  
    const freq: number[] = [];
    for (let k = 0; k < nperseg / 2; k++) freq.push((k * fs) / nperseg);
  
    return { freq, psd };
  }
  
  function hann(n: number) {
    return Array.from({ length: n }, (_, i) => 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1))));
  }
  
  // radix-2 Cooley–Tukey FFT, real input → packed output [re0, im0, re1, im1, ...]
  function fft(x: number[]): number[] {
    const N = x.length;
    if (N <= 1) return [x[0], 0];
    if ((N & (N - 1)) !== 0) throw new Error('FFT length must be power of 2');
  
    const out = new Array(N * 2).fill(0);
    for (let i = 0; i < N; i++) out[2 * i] = x[i];
  
    // bit-reversal permutation
    for (let i = 0, j = 0; i < N; i++) {
      if (j > i) {
        const ri = out[2 * i], ii = out[2 * i + 1];
        out[2 * i] = out[2 * j]; out[2 * i + 1] = out[2 * j + 1];
        out[2 * j] = ri; out[2 * j + 1] = ii;
      }
      let m = N >> 1;
      while (j >= m && m >= 2) { j -= m; m >>= 1; }
      j += m;
    }
  
    // FFT
    for (let len = 2; len <= N; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wlen = [Math.cos(ang), Math.sin(ang)];
      for (let i = 0; i < N; i += len) {
        let wr = 1, wi = 0;
        for (let j = 0; j < len / 2; j++) {
          const uRe = out[2 * (i + j)], uIm = out[2 * (i + j) + 1];
          const vRe = out[2 * (i + j + len / 2)], vIm = out[2 * (i + j + len / 2) + 1];
          const tRe = vRe * wr - vIm * wi;
          const tIm = vRe * wi + vIm * wr;
          out[2 * (i + j)] = uRe + tRe;
          out[2 * (i + j) + 1] = uIm + tIm;
          out[2 * (i + j + len / 2)] = uRe - tRe;
          out[2 * (i + j + len / 2) + 1] = uIm - tIm;
          const tmp = wr;
          wr = tmp * wlen[0] - wi * wlen[1];
          wi = tmp * wlen[1] + wi * wlen[0];
        }
      }
    }
    return out;
  }