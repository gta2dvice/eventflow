import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';

export function AttendanceScanner({ onRead }) {
  const video = useRef(null);
  const callback = useRef(onRead);
  callback.current = onRead;
  const [camera,setCamera] = useState('');
  const [error,setError] = useState('');
  useEffect(() => {
    if (!camera) return;
    let active = true;
    const scanner = new QrScanner(video.current, result => {
      if (!active) return;
      active = false;
      setCamera('');
      callback.current(result.data);
    }, { preferredCamera: camera, returnDetailedScanResult: true });
    scanner.start().catch(() => { if (active) { setError('Camera unavailable. Upload a QR image or enter the registration ID.'); setCamera(''); } });
    return () => { active = false; scanner.destroy(); };
  }, [camera]);
  return <div className="form-stack">
    <label>Camera <select value={camera} onChange={e => { setError(''); setCamera(e.target.value); }}>
      <option value="">Off</option><option value="environment">Rear camera</option><option value="user">Front camera</option>
    </select></label><video ref={video} hidden={!camera} muted playsInline />
    <label>Scan QR image <input type="file" accept="image/*" onChange={async e => {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      setCamera(''); setError('');
      try { const result = await QrScanner.scanImage(file,{ returnDetailedScanResult: true }); callback.current(result.data); }
      catch { setError('Could not read this QR image.'); }
    }} /></label>{error && <p role="alert">{error}</p>}</div>;
}
