import { useEffect, useRef, useState } from 'react';
import { Camera, Upload } from 'lucide-react';
import QrScanner from 'qr-scanner';
import { Field, Notice } from './ui.jsx';

export function AttendanceScanner({ onRead }) {
  const video = useRef(null);
  const callback = useRef(onRead);
  callback.current = onRead;
  const [camera, setCamera] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!camera) return;
    let active = true;
    const scanner = new QrScanner(
      video.current,
      (result) => {
        if (!active) return;
        active = false;
        setCamera('');
        callback.current(result.data);
      },
      { preferredCamera: camera, returnDetailedScanResult: true },
    );
    scanner.start().catch(() => {
      if (active) {
        setError('Camera unavailable. Upload a QR image or enter the registration ID.');
        setCamera('');
      }
    });
    return () => {
      active = false;
      scanner.destroy();
    };
  }, [camera]);

  return (
    <div className="attendance-scanner-box">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <Camera size={16} aria-hidden="true" />
        <span>QR Code Scanner</span>
      </div>
      <Field
        label="Camera"
        as="select"
        value={camera}
        onChange={(e) => { setError(''); setCamera(e.target.value); }}
      >
        <option value="">Off</option>
        <option value="environment">Rear camera</option>
        <option value="user">Front camera</option>
      </Field>
      <video ref={video} className="attendance-video" hidden={!camera} muted playsInline />
      <Field
        label="Scan QR image"
        type="file"
        accept="image/*"
        hint="Upload a ticket QR screenshot or photo to verify and check in."
        onChange={async (e) => {
          const file = e.target.files[0];
          e.target.value = '';
          if (!file) return;
          setCamera('');
          setError('');
          try {
            const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
            callback.current(result.data);
          } catch {
            setError('Could not read this QR image.');
          }
        }}
      />
      <div className="flex items-center gap-1.5 text-xs muted">
        <Upload size={13} aria-hidden="true" />
        <span>Supports PNG, JPEG, and WebP ticket passes</span>
      </div>
      {error && <Notice error>{error}</Notice>}
    </div>
  );
}
