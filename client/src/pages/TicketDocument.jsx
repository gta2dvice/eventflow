import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { useApiResource } from '../hooks/useApiResource.js';
import { api } from '../services/api.js';

export default function TicketDocument({ verify = false }) {
  const { id } = useParams();
  const path = '/public/' + (verify ? 'certificates/' : 'tickets/') + id;
  const { data, error, loading } = useApiResource(path);
  const [qr,setQr] = useState('');
  useEffect(() => {
    let active = true;
    if (!verify && data && !data.cancelled) QRCode.toDataURL(data.credential, { width: 240 }).then(url => active && setQr(url));
    return () => { active = false; };
  }, [id,data,verify]);
  return <main id="main" className="settings-card form-stack mx-auto max-w-xl" style={{ borderTop: '5px solid ' + (data?.color || '#4338ca') }}>
    <strong>EventFlow</strong><h1>{verify ? 'Certificate verification' : 'Your event ticket'}</h1>
    {loading && <p>Loading document…</p>}{error && <p role="alert">{error}</p>}
    {data && (verify ? <><h2>{data.valid ? 'Valid certificate' : 'Certificate revoked or invalidated'}</h2>
      <p>Certificate ID {id}</p>{data.valid && <><strong>{data.title}</strong>{data.name && <p>{data.name}</p>}<p>{data.eventName} · {data.organizer}</p><p>Issued {new Date(data.issuedAt).toLocaleDateString()}</p></>}</> :
      <><h2>{data.eventName}</h2><p>{data.name} · {data.category}</p><p>{new Date(data.startsAt).toLocaleString()} · {data.venue}</p>
      <p>{data.registrationId} · Registration {data.registrationStatus}</p>{data.cancelled ? <strong>Ticket inactive</strong> : qr && <img width="240" height="240" src={qr} alt="Private admission QR code" />}
      {data.checkedInAt && <p>Checked in {new Date(data.checkedInAt).toLocaleString()}</p>}
      <div className="flex flex-wrap gap-3 print:hidden"><a href={api.getUri({ url: path + '/ticket.pdf' })}>Download ticket PDF</a>
      <button onClick={() => window.print()}>Print ticket</button>
      {data.certificateId && <><a href={api.getUri({ url: path + '/certificate.pdf' })}>Download certificate PDF</a>
      <a href={'/verify-certificate/' + data.certificateId}>Verify certificate</a></>}</div></>)}
  </main>;
}
