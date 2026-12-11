import { DemoActions } from '../components/DemoActions.jsx';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  QrCode,
  ShieldAlert,
  Ticket,
  UserCheck,
  UsersRound,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EventLinks, EventStatuses } from '../components/EventControls.jsx';
import { AttendanceScanner } from '../components/AttendanceScanner.jsx';
import { Badge, Button, Card, EmptyState, Field, Loading, Modal, Notice, PageHeader, StatCard } from '../components/ui.jsx';
import { api, getError } from '../services/api.js';
import { formatDateTime, formatNumber } from '../utils/format.js';
import './eventParticipants.css';

function localDate(value) {
  const date = new Date(value);
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function Settings({ settings, save, disabled }) {
  const [form, setForm] = useState(settings);
  const update = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  return (
    <details className="attendance-settings-details">
      <summary className="attendance-settings-summary">
        <span>Attendance and certificate settings</span>
        <span className="text-xs font-semibold muted">Configure check-in window &amp; certification</span>
      </summary>
      <div className="attendance-settings-body">
        <form className="form-stack" onSubmit={(e) => { e.preventDefault(); save(form); }}>
          <div className="grid gap-2.5">
            {[
              ['attendanceEnabled', 'Enable check-in'],
              ['certificatesEnabled', 'Enable certificates'],
              ['publicCertificateNames', 'Show participant names on public verification'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 text-sm font-medium cursor-pointer w-fit">
                <input
                  type="checkbox"
                  checked={form[key]}
                  disabled={disabled}
                  onChange={(e) => update(key, e.target.checked)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <div className="form-grid">
            {[
              ['checkInStartsAt', 'Check-in opens'],
              ['checkInEndsAt', 'Check-in closes'],
            ].map(([key, label]) => (
              <Field
                key={key}
                label={label}
                required
                disabled={disabled}
                type="datetime-local"
                value={form[key] ? localDate(form[key]) : ''}
                onChange={(e) => update(key, e.target.value ? new Date(e.target.value).toISOString() : '')}
              />
            ))}
          </div>
          <Field
            label="Certificate title"
            required
            disabled={disabled}
            maxLength={120}
            value={form.certificateTitle}
            onChange={(e) => update('certificateTitle', e.target.value)}
          />
          <div>
            <Button type="submit" disabled={disabled}>Save settings</Button>
          </div>
        </form>
      </div>
    </details>
  );
}

function Centre({ eventId }) {
  const path = '/events/' + eventId + '/attendance';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [entry, setEntry] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState('');
  const [revokingId, setRevokingId] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');
  const lock = useRef(false);
  const refresh = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let sequence = 0;
    async function load() {
      const request = ++sequence;
      try {
        const result = await api.get(path, { signal: controller.signal });
        if (request === sequence && !controller.signal.aborted) {
          setData(result);
          setError('');
        }
      } catch (e) {
        if (!controller.signal.aborted && request === sequence) setError(getError(e).message);
      }
    }
    refresh.current = load;
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, 10000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [path]);

  async function act(task) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await task();
      setNotice(typeof result === 'string' ? { text: result, tone: 'success' } : result);
      await refresh.current();
    } catch (e) {
      setNotice({ text: getError(e).message, tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function scan(credential) {
    act(async () => {
      const r = await api.post(path + '/check-in', { credential: credential.trim() });
      setEntry('');
      return {
        text: `${r.duplicate ? 'Already checked in' : 'Checked in'} · ${r.name || 'Participant'} · ${new Date(r.checkedInAt).toLocaleString()}`,
        tone: r.duplicate ? 'info' : 'success',
      };
    });
  }

  function issue(registrationId) {
    act(async () => {
      const r = await api.post(path + '/certificates', registrationId ? { registrationId } : { all: true });
      return 'Certificates issued: ' + r.issued;
    });
  }

  async function submitRevoke(event) {
    event.preventDefault();
    if (!revokingId || !revokeReason.trim()) return;
    const id = revokingId;
    const reason = revokeReason.trim();
    setRevokingId(null);
    setRevokeReason('');
    await act(async () => {
      await api.post(`${path}/certificates/${id}/revoke`, { reason });
      return 'Certificate revoked.';
    });
  }

  const attended = data?.people.filter((r) => r.checkedInAt) || [];
  const eligible = data?.people.filter((r) => r.eligible) || [];
  const arrivals = eligible.filter((r) => r.checkedInAt).length;
  const attendancePct = eligible.length ? Math.round((arrivals * 100) / eligible.length) : 0;
  const rows =
    data?.people.filter(
      (r) =>
        (!category || r.category === category) &&
        (!status || status === (r.checkedInAt ? 'attended' : 'pending')) &&
        (r.registrationId + ' ' + (r.name || '')).toLowerCase().includes(q.toLowerCase()),
    ) || [];
  const peak = data?.trend.reduce((best, row) => (!best || row.count > best.count ? row : best), null);

  return (
    <div className="form-stack">
      <PageHeader
        backTo="/events"
        backLabel={<><ArrowLeft size={15} /> My Events</>}
        title="Attendance & certificates"
        subtitle={data?.name}
        badges={data?.cancelled ? <EventStatuses publishingStatus="cancelled" /> : undefined}
      />

      <DemoActions page="attendance" eventId={eventId} />
      <EventLinks id={eventId} current="attendance" />

      {error && <Notice error>{error}</Notice>}
      {!data && !error && <Loading label="Loading attendance…" />}
      {notice && (
        <Notice tone={notice.tone} error={notice.tone === 'error'}>
          <strong>{notice.text}</strong>
        </Notice>
      )}

      {data && (
        <>
          <div className="attendance-kpi-strip">
            <StatCard label="Registered" value={formatNumber(data.people.length)} icon={UsersRound} tone="indigo" />
            <StatCard label="Eligible" value={formatNumber(eligible.length)} icon={Ticket} tone="blue" />
            <StatCard label="Checked in" value={formatNumber(attended.length)} icon={UserCheck} tone="green" />
            <StatCard label="Pending" value={formatNumber(Math.max(0, eligible.length - arrivals))} icon={Clock} tone="amber" />
            <StatCard label="Attendance rate" value={`${attendancePct}%`} icon={Award} tone="indigo" />
          </div>

          <Settings
            settings={data.settings}
            disabled={busy || data.cancelled}
            save={(form) => act(async () => { await api.patch(path + '/settings', form); return 'Settings saved.'; })}
          />

          <div className="attendance-grid">
            <Card className="settings-card form-stack">
              <div className="section-heading mb-0">
                <div>
                  <h2>Check in</h2>
                  <p>Enter a registration ID or scan a private admission QR pass.</p>
                </div>
              </div>

              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  scan(entry);
                }}
              >
                <Field
                  label="Registration ID"
                  required
                  placeholder="e.g. EF-9A8B7C6D..."
                  value={entry}
                  onChange={(e) => setEntry(e.target.value)}
                />
                <div>
                  <Button type="submit" disabled={busy}>
                    <QrCode size={16} /> Check in participant
                  </Button>
                </div>
              </form>

              <AttendanceScanner onRead={scan} />
            </Card>

            <Card className="settings-card form-stack">
              <div className="section-heading mb-0">
                <div>
                  <h2>Live attendance</h2>
                  <p>Real-time arrivals across ticket categories</p>
                </div>
                {peak && <Badge tone="indigo">Peak: {peak.hour} ({peak.count})</Badge>}
              </div>

              {data.categories.length > 0 && (
                <div className="grid gap-2.5">
                  {data.categories.map((c) => {
                    const pct = c.total ? Math.round((c.attended / c.total) * 100) : 0;
                    return (
                      <div key={c.name} className="grid gap-1">
                        <div className="flex justify-between text-xs font-semibold ef-tabular">
                          <span>{c.name}</span>
                          <span className="muted">{c.attended} of {c.total} ({pct}%)</span>
                        </div>
                        <div className="progress-track">
                          <div className="progress-fill progress-fill-green" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {peak && (
                <div className="event-chart" style={{ height: '12rem' }} role="img" aria-label="Hourly check-in chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="hour" tick={{ fill: '#526075', fontSize: 12 }} />
                      <YAxis allowDecimals={false} width={36} tick={{ fill: '#526075', fontSize: 12 }} />
                      <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 13 }} />
                      <Bar dataKey="count" name="Check-ins" fill="#3b44d1" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 form-stack">
                <h3 className="text-sm font-bold">Recent check-ins</h3>
                {attended.length ? (
                  <ul className="record-list">
                    {attended.slice(0, 5).map((r) => (
                      <li key={r.registrationId} className="px-0">
                        <div className="record-text">
                          <strong>{r.name || r.registrationId}</strong>
                          <small className="ef-mono">{r.registrationId}</small>
                        </div>
                        <span className="record-date">{formatDateTime(r.checkedInAt)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="field-hint">No check-ins yet.</p>
                )}
              </div>
            </Card>
          </div>

          <Card className="settings-card form-stack">
            <div className="section-heading mb-0">
              <div>
                <h2>Attendance register</h2>
                <p>Issue tickets, track arrival status, and manage verifiable certificates.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a className="button button-secondary button-sm" href={api.getUri({ url: path + '/export.csv', params: { q, category, status } })}>
                  <Download size={14} /> Export filtered CSV
                </a>
                <a className="button button-secondary button-sm" href={api.getUri({ url: path + '/certificate-preview.pdf' })} target="_blank" rel="noreferrer">
                  <FileText size={14} /> Preview certificate PDF
                </a>
                <Button size="sm" disabled={busy || !data.settings.certificatesEnabled} onClick={() => issue()}>
                  <Award size={14} /> Issue all eligible certificates
                </Button>
              </div>
            </div>

            <div className="participant-filters">
              <Field
                label="Search name or registration ID"
                type="search"
                placeholder="Search attendee or ID"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <Field label="Ticket category" as="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All categories</option>
                {data.categories.map((c) => <option key={c.name}>{c.name}</option>)}
              </Field>
              <Field label="Attendance status" as="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                <option value="attended">Checked in</option>
                <option value="pending">Pending</option>
              </Field>
            </div>

            {ticket && (
              <Notice tone="success">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>Private ticket link generated.</span>
                  <a className="button button-secondary button-sm" href={ticket}>
                    <ExternalLink size={14} /> Open participant ticket
                  </a>
                </div>
              </Notice>
            )}

            {!rows.length ? (
              <EmptyState icon={UsersRound} title="No matching participants">
                Adjust your search or status filters to inspect attendance records.
              </EmptyState>
            ) : (
              <ul className="grid gap-2.5 list-none p-0 m-0">
                {rows.map((r) => (
                  <li key={r.registrationId} className="attendance-register-item">
                    <div className="grid gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-bold">{r.name || 'Participant'}</strong>
                        <Badge tone={r.checkedInAt ? 'green' : 'neutral'}>
                          {r.checkedInAt ? <><CheckCircle2 size={12} /> Checked in</> : 'Pending'}
                        </Badge>
                        {r.certificateId && (
                          <Badge tone={r.revoked ? 'red' : 'indigo'}>
                            {r.revoked ? 'Certificate revoked' : 'Certificate issued'}
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs muted">
                        <span className="ef-mono">{r.registrationId}</span> · {r.category}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          act(async () => {
                            const result = await api.post(path + '/tickets/' + r.registrationId);
                            setTicket(result.path);
                            return 'Ticket link ready.';
                          })
                        }
                      >
                        <Ticket size={14} /> Get ticket link
                      </Button>

                      {r.eligible && r.checkedInAt && !r.certificateId && (
                        <Button size="sm" disabled={busy} onClick={() => issue(r.registrationId)}>
                          <Award size={14} /> Issue certificate
                        </Button>
                      )}

                      {r.certificateId && (
                        <a className="button button-secondary button-sm" href={'/verify-certificate/' + r.certificateId}>
                          <ExternalLink size={14} /> Verify certificate
                        </a>
                      )}

                      {r.certificateId && !r.revoked && (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busy}
                          onClick={() => { setRevokingId(r.certificateId); setRevokeReason(''); }}
                        >
                          <ShieldAlert size={14} /> Revoke certificate
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      {revokingId && (
        <Modal title="Revoke certificate?" onClose={() => { if (!busy) setRevokingId(null); }}>
          <form className="form-stack" onSubmit={submitRevoke}>
            <p className="muted text-sm">
              Revoking immediately invalidates public verification and PDF downloads for this certificate.
            </p>
            <Field
              label="Reason for revocation"
              required
              maxLength={240}
              multiline
              rows={3}
              placeholder="e.g. Duplicate registration or attendance adjustment"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
            <div className="modal-actions">
              <Button variant="secondary" disabled={busy} onClick={() => setRevokingId(null)}>Cancel</Button>
              <Button type="submit" variant="danger" loading={busy}>Confirm revocation</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default function Attendance() {
  const { eventId } = useParams();
  return <Centre key={eventId} eventId={eventId} />;
}

