export function exportCSV(rows: Array<Record<string, any>>, filename = 'hrv.csv') {
    if (!rows?.length) return;
    const headers = Object.keys(rows[0]);
    const esc = (v: any) => {
      if (v == null) return '';
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv =
      [headers.join(',')]
        .concat(rows.map(r => headers.map(h => esc(r[h])).join(',')))
        .join('\n');
  
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  
  export async function exportPDF(summary: Record<string, any>, rrMs: number[], filename = 'hrv-report.pdf') {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
  
    let y = 12;
    doc.setFontSize(16);
    doc.text('HRV Report', 10, y);
    y += 8;
  
    doc.setFontSize(11);
    for (const [k, v] of Object.entries(summary)) {
      const line = `${k}: ${v}`;
      if (y > 280) { doc.addPage(); y = 12; }
      doc.text(line, 10, y);
      y += 6;
    }
  
    // RR table
    doc.addPage();
    doc.setFontSize(12);
    doc.text('RR intervals (ms)', 10, 12);
  
    const chunk = 40;
    let lineY = 20;
    for (let i = 0; i < rrMs.length; i += chunk) {
      const txt = rrMs.slice(i, i + chunk).join(', ');
      if (lineY > 280) { doc.addPage(); lineY = 12; }
      doc.text(txt, 10, lineY);
      lineY += 6;
    }
  
    doc.save(filename);
  }