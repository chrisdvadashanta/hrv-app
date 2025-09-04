import React from 'react';

type Props = {
  label: string;
  value: string | number;
  sub?: string;
};

export function MetricCard({ label, value, sub }: Props) {
  return (
    <div style={{
      background: '#fff',
      border: '1px solid #ececf3',
      borderRadius: '12px',
      padding: '12px',
      flex: '1 1 120px',
      minWidth: '120px'
    }}>
      <div style={{ fontSize: '0.8em', color: '#666', marginBottom: '4px' }}>{label}</div>
      <div style={{ fontSize: '1.3em', fontWeight: 600 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.8em', color: '#999' }}>{sub}</div>}
    </div>
  );
}