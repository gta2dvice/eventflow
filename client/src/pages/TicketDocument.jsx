import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, ExternalLink, Printer, ShieldCheck, ShieldX } from 'lucide-react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { Badge, Brand, Button, Loading, Notice } from '../components/ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api } from '../services/api.js';

export default function TicketDocument({ verify = false }) {
  const { id } = useParams();
  const path = '/public/' + (verify ? 'certificates/' : 'tickets/') + id;
  const { data, error, loading } = useApiResource(path);
  const [qr, setQr] = useState('');

  useEffect(() => {
    let active = true;
    if (!verify && data && !data.cancelled) {
      QRCode.toDataURL(data.credential, { width: 240, margin: 1 }).then((url) => active && setQr(url));
    }
    return () => { active = false; };
  }, [id, data, verify]);

  const accent = data?.color || '#3b44d1';

  return (
    <main id="main" className="document-shell">
      <div className="document-topbar print:hidden">
        <Brand />
        <Badge tone={verify ? (data?.valid ? 'green' : 'neutral') : 'indigo'}>
          {verify ? 'Credential verification' : 'Admission pass'}
        </Badge>
      </div>

      {loading && <Loading label="Loading document…" />}
      {error && (
        <div className="w-full max-w-xl">
          <Notice error>{error}</Notice>
        </div>
      )}

      {data && verify && (
        <article className="verify-card" style={{ borderTop: `5px solid ${accent}` }}>
          <div className={`verify-status-band ${data.valid ? 'verify-status-valid' : 'verify-status-invalid'}`}>
            {data.valid ? <ShieldCheck size={28} aria-hidden="true" /> : <ShieldX size={28} aria-hidden="true" />}
            <div>
              <h1 className="text-sm font-bold uppercase tracking-wider opacity-85">Certificate verification</h1>
              <h2>{data.valid ? 'Valid certificate' : 'Certificate revoked or invalidated'}</h2>
            </div>
          </div>

          <div className="verify-body">
            <dl className="participant-details">
              <div className="sm:col-span-2">
                <dt>Certificate ID</dt>
                <dd className="ef-mono break-all">{id}</dd>
              </div>
              {data.valid && (
                <>
                  <div className="sm:col-span-2">
                    <dt>Credential title</dt>
                    <dd className="text-base font-bold">{data.title}</dd>
                  </div>
                  {data.name && (
                    <div>
                      <dt>Recipient</dt>
                      <dd className="text-base font-bold">{data.name}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Issued date</dt>
                    <dd className="ef-tabular">{new Date(data.issuedAt).toLocaleDateString()}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt>Event &amp; organizer</dt>
                    <dd>{data.eventName} · {data.organizer}</dd>
                  </div>
                </>
              )}
            </dl>
            {!data.valid && (
              <p className="muted text-sm">
                This certificate is no longer valid because it was revoked by the organizer or the associated registration/event was cancelled.
              </p>
            )}
          </div>
        </article>
      )}

      {data && !verify && (
        <article className="ticket-pass" style={{ '--pass-accent': accent }}>
          <div className="ticket-pass-banner">
            <span className="ticket-pass-kicker">EventFlow Official Pass</span>
            <h1>Your event ticket</h1>
            <p className="text-sm opacity-95 font-medium">{data.eventName}</p>
          </div>

          <div className="ticket-pass-body">
            <div className="ticket-pass-grid">
              <dl className="ticket-pass-meta">
                <div className="ticket-meta-pair">
                  <dt>Attendee</dt>
                  <dd>{data.name || 'Participant'} · <Badge tone="indigo">{data.category}</Badge></dd>
                </div>
                <div className="ticket-meta-pair">
                  <dt>Date &amp; Venue</dt>
                  <dd className="ef-tabular">{new Date(data.startsAt).toLocaleString()} · {data.venue || 'Online'}</dd>
                </div>
                <div className="ticket-meta-pair">
                  <dt>Registration ID</dt>
                  <dd className="ef-mono">{data.registrationId}</dd>
                </div>
                <div className="ticket-meta-pair">
                  <dt>Status</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <Badge tone={data.cancelled ? 'red' : 'green'}>Registration {data.registrationStatus}</Badge>
                    {data.checkedInAt && (
                      <Badge tone="green">
                        <CheckCircle2 size={12} /> Checked in {new Date(data.checkedInAt).toLocaleString()}
                      </Badge>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="ticket-qr-box">
                {data.cancelled ? (
                  <Badge tone="red">Ticket inactive</Badge>
                ) : (
                  qr && <a href={qr} download="admission-qr.png" aria-label="Download admission QR image"><img width="200" height="200" src={qr} alt="Private admission QR code" /><span>Download QR image</span></a>
                )}
                {!data.cancelled && <span className="text-xs muted font-medium">Present at check-in</span>}
              </div>
            </div>

            <hr className="ticket-divider" />

            <div className="ticket-actions print:hidden">
              <a className="button button-primary button-sm" href={api.getUri({ url: path + '/ticket.pdf' })}>
                <Download size={15} /> Download ticket PDF
              </a>
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer size={15} /> Print ticket
              </Button>
              {data.certificateId && (
                <>
                  <a className="button button-secondary button-sm" href={api.getUri({ url: path + '/certificate.pdf' })}>
                    <Award size={15} /> Download certificate PDF
                  </a>
                  <a className="button button-ghost button-sm" href={'/verify-certificate/' + data.certificateId}>
                    <ExternalLink size={15} /> Verify certificate
                  </a>
                </>
              )}
            </div>
          </div>
        </article>
      )}
    </main>
  );
}
