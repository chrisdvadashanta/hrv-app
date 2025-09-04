// BLE connector for Polar H10 (Heart Rate Service 0x180D / Characteristic 0x2A37)
// Parses Heart Rate Measurement notifications and extracts HR + RR intervals.

export type HRPacket = {
    timestamp: number;     // ms (Date.now)
    hr: number;            // bpm
    rrsMs: number[];       // RR intervals in ms (may contain 0..N values per packet)
    contact?: boolean;     // if available
  };
  
  export async function connectPolarH10(onPacket: (p: HRPacket) => void): Promise<() => void> {
    if (!navigator.bluetooth) throw new Error('Web Bluetooth not supported in this browser');
  
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [0x180d] }], // Heart Rate service
      optionalServices: [0x180d],
    });
  
    const server = await device.gatt!.connect();
    const svc = await server.getPrimaryService(0x180d);
    const chr = await svc.getCharacteristic(0x2a37); // Heart Rate Measurement
  
    const handle = (ev: Event) => {
      const value = (ev.target as BluetoothRemoteGATTCharacteristic).value!;
      const pkt = parseHeartRateMeasurement(value);
      if (pkt) onPacket(pkt);
    };
  
    await chr.startNotifications();
    chr.addEventListener('characteristicvaluechanged', handle);
  
    const disconnect = () => {
      try { chr.removeEventListener('characteristicvaluechanged', handle); } catch {}
      try { chr.stopNotifications(); } catch {}
      try { device.gatt?.disconnect(); } catch {}
    };
  
    // auto-disconnect cleanup
    device.addEventListener('gattserverdisconnected', () => disconnect());
    return disconnect;
  }
  
  function parseHeartRateMeasurement(dv: DataView) {
    // Spec: https://www.bluetooth.com/specifications/specs/heart-rate-profile-1-0/
    const flags = dv.getUint8(0);
    const hr16 = (flags & 0x01) !== 0;              // bit0: HR format (0=uint8, 1=uint16)
    const contactDetected = (flags & 0x06) === 0x06;// bits1-2: contact detected & supported
    const energyPresent = (flags & 0x08) !== 0;     // bit3: energy expended present
    const rrPresent = (flags & 0x10) !== 0;         // bit4: RR-interval values present
  
    let idx = 1;
    const hr = hr16 ? dv.getUint16(idx, true) : dv.getUint8(idx);
    idx += hr16 ? 2 : 1;
  
    if (energyPresent) idx += 2; // skip Energy Expended (uint16)
  
    const rrsMs: number[] = [];
    if (rrPresent) {
      while (idx + 1 < dv.byteLength) {
        const rr1024 = dv.getUint16(idx, true); // in units of 1/1024s
        const rrMs = (rr1024 * 1000) / 1024;
        if (rrMs > 0) rrsMs.push(rrMs);
        idx += 2;
      }
    }
  
    return { timestamp: Date.now(), hr, rrsMs, contact: contactDetected } as HRPacket;
  }